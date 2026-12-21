# PHASE 6: CONSTRAINTS, VALIDATION, SOLVER, GENERATION

Attach: `00-master-context.md`. PDF pages: Constraints, Validation details, Validation history, Generate timetable (normal + blocked + confirm dialog), Generating, Background banner + Cancel dialog, Generation complete, Option detail, Option C invalid, Generation failed, Partial result, Generation history, Run detail.

## Goal
Generate up to 5 valid timetable alternatives from an immutable snapshot, with honest progress, safe cancel, independent re-validation, readable failure reasons and full run history.

## 6.1 Constraints
- `constraint_sets` (versioned `c1, c2...`): institution default set + project overrides. Hard rules (12, ids stable, only workload is CONFIGURABLE), soft preferences (8, enabled flag + High/Medium/Low), limits grouped Section / Faculty / Laboratory (current, type REQUIRED|CONFIGURABLE|OPTIONAL, source INHERITED|OVERRIDDEN).
- Override guard: a project value may tighten but never exceed a mandatory institution rule (e.g. 5 consecutive when the institution max is 4 returns an inline error "Not allowed. A project cannot go above the institution rule of 4."). Disabled preference stores no priority and shows "-".
- Reset to Defaults dialog lists the overrides it removes. Any change bumps the constraint version and marks earlier validation stale.
- Room kinds explainer (fixed classroom, general-purpose, specialist, laboratory) lives on this screen and in Blueprint step 3.

## 6.2 Validation (extend `packages/validation`)
- Three stages share one engine: **blueprint**, **candidate** (generated timetable), **final**. Candidate/final rules operate on a timetable grid: cell = { sectionId, day, period, subjectId, facultyId, roomId, locked }.
- Implement all 12 hard rules for candidates and the soft-preference scorers. Each metric (student gaps, workload balance, highest faculty load, preferences met x of 10) is computed **only from data actually measured**.
- Validation details screen: summary strip (checks, passed, blocking, warnings, info, last validated), groups (Academic structure, Faculty, Rooms & labs, Timetable constraints, Scheduling feasibility), issue detail (project, section, subject, faculty, room, period, why, 3 suggested fixes with deep links, "nothing changes until you confirm"), validation history (runs, resolved issues listed separately, stale banner when blueprint changed).
- **Golden fixtures** from Phase 4 are extended with candidate-stage cases. They are the contract with the solver (see 6.3).

## 6.3 Solver service (`services/solver`, Python, OR-Tools CP-SAT)
- HTTP (FastAPI) or gRPC. Input: the immutable snapshot + constraint set + `alternatives` N + priorities + time limit + `snapshotHash` + `seed`. Output: N candidates (cells), per-candidate solver stats, stage events, and `snapshotHash` echoed (the API rejects a result whose hash doesn't match the run).
- Model: variables per (section, subject-session, day, period); faculty/room/section no-overlap; availability; consecutive blocks; capacity/type/equipment compatibility; fixed rooms; workload hard limit when enabled; objective from priorities (workload balance, gaps, distribution, room utilization, lab scheduling). Different seeds / objective weights produce alternatives A, B, C.
- **Infeasibility explanation**: use assumption literals / unsat cores to map to readable reasons ("Computer Lab 1 was the only compatible lab for ECE-A and ECE-B; no candidate could share it") with affected section, subject, faculty, room, period, and suggested fixes. This is the Generation failed page.
- Decompose independent groups (no shared faculty/rooms) and solve in parallel; reconcile shared resources.
- Deterministic: record seed + solver version; the same input reproduces the same output.
- Cooperative cancel (check a Redis flag between solver callbacks); timeout returns a flagged **partial** result.
- **Test contract**: the solver test suite loads the same golden fixtures and asserts every produced candidate yields **zero hard issues from the TypeScript validator**, plus property tests on random small institutions ("any solver output passes validation").

## 6.4 Generation pipeline (API + worker)
Stages (exactly eight, shown in this order): 1 Blueprint validation, 2 Resource and availability checks, 3 Candidate timetable generation, 4 Faculty, room and section allocation, 5 Constraint checking for each candidate, 6 Candidate optimization and scoring, 7 Ranking of valid alternatives, 8 Generation completion.
- `POST /projects/:id/generation-runs` (idempotent) -> create `generation_runs` (runId R-014, blueprint version, constraint version, resource snapshot version, options, priorities, time limit, startedBy, status Queued). Blocked with a typed error if blueprint validation has blocking issues (the Generate button is disabled and the blocked screen lists them with Fix links).
- Worker (BullMQ, per-institution concurrency cap, retries with backoff for infra errors only, dead-letter): runs stages 1-2 in TS, calls solver for 3-4, then **re-validates every candidate independently with `@slotly/validation`** (stage 5). Failed candidates are stored as Invalid, not ranked, not selectable. Stage 6 scores. Stage 7 ranks valid ones only. Stage 8 stores `alternatives` and notifies.
- Run statuses: Queued, Starting, Running, Optimizing, Final validation, Completed, Failed, Cancelled. Section status (Completed / In progress / Failed) is separate from overall progress. No ETA unless reliable ("Estimate not available yet").
- Progress: solver -> Redis pub/sub -> `gen:progress` Socket.IO events (`/generation` namespace) with stage, section statuses, log lines. State persisted so leaving the page and returning shows the correct state. Dashboard banner "Generating ... 58% ... View progress / Cancel" fed by the same events.
- **Cancel**: dialog; sets the flag; keeps Blueprint, earlier runs, published timetable. Status Cancelled kept in history.
- **Notifications**: in-app always, email optional (Brevo template generationFinished / generationFailed).
- **Failure vs validation failure** are different screens: validation failure = before generation (Blueprint issue, Generate locked); generation failure = after start (failed stage, reason, category, affected entities, suggestions, Retry disabled until something changed, recovery actions). Partial result is clearly "Incomplete, not usable", cannot be compared, edited or published.
- Results screen: each alternative shows validity, hard violations, warnings, soft preference score (x of 10), overall score, student gaps, ranking (#1, #2, or "Not ranked"). Recommendation reasoning cites only real metrics from valid options. Open in Editor creates a **draft** version (no publish). Option detail and Invalid option detail screens.
- History: per run id, date, blueprint/constraint/resource versions, options, status, validation, actions (View, Alternatives, Compare). Run detail page ("Saved exactly as it ran"). Runs are never overwritten or recomputed.

## Caching
Immutable data (snapshots, finished runs, alternatives) cached with long TTL by id; never invalidated. Generation progress is never cached beyond pub/sub + the run document. Write-around for large candidate payloads (store in object storage + pointer if > 1 MB).

## Acceptance criteria
- Seeded CSE project yields A and B valid and C invalid via a forced fixture (test), A is recommended from valid ones only.
- Seeded ECE project fails at stage 4 with the exact explanation; stages 1-3 Completed, 5-8 Not started.
- A tampered candidate (hard violation injected) is rejected by stage 5.
- Cancel mid-run stops the solver within a few seconds and leaves no partial published state.
- Replaying a run with the same seed reproduces identical cells.
- Benchmark: 150 sections solves within the agreed budget (record the number in `docs/PERF.md`).

## Tests
Shared golden fixtures run on both engines, property tests, worker integration tests with a stub `ISolver`, e2e Generate -> Generating -> Complete / Failed.
