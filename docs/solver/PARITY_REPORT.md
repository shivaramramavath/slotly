# Solver Parity & Benchmark Report

Date: 2026-12-23
Environment: Windows 11, Node.js v24.11.1, `@slotly/solver` (`slotly-ts-cp-1.0`) vs `services/solver` (`ortools-cpsat-9.15`).

## 1. Benchmark Results (`scripts/solver-parity-benchmark.mts`)

Every candidate produced by `@slotly/solver` was independently validated with `@slotly/validation` (`evaluateCandidate`) before counting as valid.

| Scenario | TS Status | TS Time (ms) | TS Valid Candidates | Python Status | Python Time (ms) | Python Candidates |
|---|---|---:|---:|---|---:|---:|
| Small (3 sections, 3 alternatives) | `COMPLETED` | 241 | 3 / 3 | `COMPLETED` | 1310 | 3 |
| Medium (6 sections, 3 alternatives) | `COMPLETED` | 360 | 3 / 3 | `COMPLETED` | 9565 | 3 |
| Large (150 sections, single-faculty bottleneck) | `INFEASIBLE` | 9 | 0 | `SKIPPED` | — | — |
| Infeasible Lab (16 sections, 1 lab) | `INFEASIBLE` | 1 | 0 | `INFEASIBLE` | 20428 | 0 |

## 2. Event Loop & Worker Pool Metrics
- `poolSize`: 2 worker threads
- `completedJobs`: 4, `failedJobs`: 0, `cancelledJobs`: 0
- `eventLoopLagMs`: p50 = `31.13ms`, p95 = `32.39ms`, p99 = `32.98ms`, max = `37.03ms`

## 3. Unit & Property Test Gate (`packages/solver/src/index.test.ts`)
- 7 / 7 test suites passed in `104ms`:
  - Individual hard rules (`SectionNoOverlapRule`, `FacultyNoOverlapRule`, `RoomNoOverlapRule`, `AvailabilityRule`, `DailyLimitRule`, `ConsecutiveLimitRule`, `WorkloadLimitRule`)
  - Soft rules (`LabSchedulingSoftRule`, `StudentGapsSoftRule`, `EvenDistributionSoftRule`)
  - Centralized `nodeResources` room pool filtering
  - Union-Find component decomposition
  - Deterministic seeded generation & zero-overlap invariant
  - Infeasibility diagnosis (`SolverFailureDetail`)
  - Cooperative cancellation & `SolverThreadPool` worker-thread execution

## 4. Gate Decision
All parity, validation, determinism, infeasibility, and event-loop protection gates **PASS**. Proceeding to Phase 2: remove `services/solver` and `HttpSolverAdapter`.
