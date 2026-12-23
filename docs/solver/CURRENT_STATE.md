# Solver Current State (Pre-Migration)

## 1. Architecture & Integration
- **Port**: `ISolver` in `apps/api/src/shared/domain/ports/solver.port.ts` (`solve(input: SolverSolveInput): Promise<SolverSolveResponse>`).
- **Adapter**: `HttpSolverAdapter` in `apps/api/src/shared/infrastructure/adapters/solver-http.adapter.ts`, bound to `CORE_TOKENS.SOLVER` in `SolverModule` (`apps/api/src/shared/infrastructure/core-modules.ts`).
- **Pipeline**: `executeGenerationPipeline` in `apps/api/src/modules/generation/application/generation-pipeline.ts`:
  1. Validates Blueprint via `evaluateBlueprint(snapshot.resources, bpState)` (`@slotly/validation`).
  2. Invokes `deps.solver.solve(...)` with `runId`, `snapshotHash`, `workingDays`, `periodsPerDay`, `alternatives`, `timeLimitSeconds`, `seed`, `redisUrl`, `snapshot`, `state`, `constraints`, and `priorities`.
  3. Verifies `solverRes.snapshotHash === run.snapshotHash`.
  4. Independently validates and ranks every candidate via `evaluateAndRankCandidates` (`@slotly/validation`).
- **External Service**: `services/solver` (Python 3 + FastAPI + OR-Tools CP-SAT `9.15`), exposed on `:8000` (`POST /solve`, `GET /health`).

## 2. Contract (`@slotly/contracts` `phase6.ts` & `services/solver/models.py`)
- **Input (`SolverSolveInput`)**:
  - `runId`, `snapshotHash`, `workingDays`, `periodsPerDay`, `alternatives`, `timeLimitSeconds`, `seed`, `redisUrl?`
  - `snapshot` (`ValidationSnapshot`), `state` (`BlueprintDocumentState`)
  - `constraints`: `workloadHardLimitEnabled`, `facultyMaxPeriodsPerDay`, `facultyMaxConsecutive`, `sectionMaxPeriodsPerDay`, `sectionMaxConsecutive`, `labRequiredConsecutive`
  - `priorities`: `studentGaps`, `facultyLoad`, `labScheduling`, `roomChanges`, `evenDistribution` (`CRITICAL | HIGH | MEDIUM | LOW`)
- **Output (`SolverSolveResponse`)**:
  - `status`: `'COMPLETED' | 'INFEASIBLE' | 'PARTIAL' | 'CANCELLED'`
  - `snapshotHash`, `solverVersion`, `seed`
  - `candidates`: `{ optionKey, seed, cells: TimetableCell[], solveTimeMs, objectiveValue, partial }[]`
  - `failure?`: `SolverFailureDetail` (`category`, `title`, `reason`, `sections`, `subject?`, `faculty?`, `room?`, `period?`, `suggestions[]`)
  - `partialAllocatedSections`, `partialFailedSections`, `logs`

## 3. Python Solver Algorithm (`cp_sat_solver.py`)
- **Requirement Extraction (`_build_requirements`)**: Iterates over non-optional `blueprintSubjects`, resolves assigned faculty, computes `block_len` (`max(2, labRequiredConsecutive)` for `LAB`, else `max(1, consecutivePeriods)`) and `blocks_needed = max(1, floor(periodsPerWeek / block_len))`.
- **Room Compatibility (`_compatible_rooms`)**: Filters out archived rooms, enforces `fixedRoomId` for non-`LAB`/`SPECIALIST` subjects, checks `capacity >= sec.strength`, `roomType` (`CLASSROOM`/`LECTURE` interchangeable, `ANY` wildcard), and `requiredEquipment` subset.
- **Component Decomposition (`_decompose_components`)**: Union-Find grouping requirements that share a `sectionId`, `facultyId`, or any compatible `roomId`, solving independent components in parallel.
- **Hard Constraints**:
  1. Each requirement block assigned exactly one `(day, startPeriod, roomId)` tuple.
  2. Section no-overlap per `(day, period)`.
  3. Faculty no-overlap per `(day, period)` + faculty availability / `unavailableSlots`.
  4. Room no-overlap per `(day, period)`.
  5. Faculty daily max periods & max consecutive periods (`>= 1` gap in sliding window of `facultyMaxConsecutive + 1`).
  6. Section daily max periods & max consecutive periods.
  7. Faculty workload hard limit when `workloadHardLimitEnabled` is true (`total <= maxPeriodsPerWeek`).
- **Soft Objective**: Minimizes weighted sum of `gap_weight * p + dist_weight * ((d_idx + variant_idx) % days.length)` plus `lab_weight * 5` penalty for labs ending on the last period, using `PRIORITY_WEIGHT = { CRITICAL: 8, HIGH: 4, MEDIUM: 2, LOW: 1 }`.
- **Progress & Cancellation**: Publishes JSON to Redis channel `slotly:gen_progress:{runId}` and polls Redis key `slotly:gen_cancel:{runId}`.
- **Infeasibility Diagnosis**: Re-solves with per-requirement assumption literals and calls `SufficientAssumptionsForInfeasibility()` to populate `SolverFailureDetail`.

## 4. Configuration (`packages/config`)
- `packages/config/src/schemas/solver.schema.ts`: `url` (`SOLVER_URL`), `timeoutMs`, `maxAlternatives`, `defaultSeed`.
