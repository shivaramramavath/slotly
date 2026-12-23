# Solver Migration Architecture Decisions

## 1. Engine Choice (No Official OR-Tools CP-SAT for Node.js)
- **Constraint**: Google OR-Tools CP-SAT has no official Node.js/TypeScript package.
- **Decision**: Implement a pure TypeScript solver engine inside `@slotly/solver` behind a strategy interface (`ISolverEngineStrategy`).
  - **Phase 1 (Exact Feasibility)**: Constraint-propagation + backtracking search with Minimum Remaining Values (MRV), Least Constraining Value (LCV) with deterministic seeded tie-breaking (`mulberry32`), forward-checking on section/faculty/room occupancy, daily limits, consecutive-period sliding windows, and workload limits, plus randomized restarts within the time budget.
  - **Phase 2 (Optimization)**: Local search / simulated annealing over valid placements to optimize soft priorities (`studentGaps`, `evenDistribution`, `labScheduling`, `facultyLoad`, `roomChanges`) and produce distinct, deterministic alternatives (`A`, `B`, `C`, ...).
  - **Infeasibility Diagnosis**: Deletion-based conflict minimization (QuickXplain-style subset reduction) on failed components to pinpoint minimal conflicting requirements and emit structured `SolverFailureDetail` diagnostics.
  - **Domain Rules**: Composable `ISolverRule` classes (`HardRule` / `SoftRule`) registered in `SolverRuleRegistry`, keeping every constraint isolated, unit-testable, and extensible.
  - **Validation Invariant**: `@slotly/validation` (`evaluateAndRankCandidates`) remains the sole authority on timetable validity. Every generated candidate is independently re-validated before ranking.

## 2. Event Loop Protection (Worker Threads Pool)
- **Constraint**: Timetable search is CPU-bound and can run for seconds or minutes; running it on the main Node.js thread would freeze HTTP, auth, and Socket.IO traffic.
- **Decision**: Execute all solves inside a bounded Node.js `worker_threads` pool (`SolverThreadPool` in `@slotly/solver`):
  - Bounded worker pool size (`SOLVER_POOL_SIZE`, default `min(4, max(1, cpus - 1))`).
  - Per-institution active solve concurrency cap & bounded job queue.
  - Per-worker memory ceiling via `worker_threads` `resourceLimits.maxOldGenerationSizeMb` (`SOLVER_WORKER_MAX_MEMORY_MB`).
  - Automatic worker replacement on unexpected exit/crash and graceful pool drain on `SIGTERM`/`SIGINT` (`OnModuleDestroy`).
  - Event-loop lag monitoring via `perf_hooks.monitorEventLoopDelay` reported in `/ready` and `/metrics` (`slotly_solver_*` Prometheus gauges/counters).

## 3. Deployment Mode Switch (API Process vs Worker)
- **Trade-off**: Running CPU-intensive solves in-process in `apps/api` eliminates the Python service, container, and HTTP hop (the primary goal), while sharing memory/CPU with HTTP handlers. Under heavy multi-tenant load, isolating solves to `apps/worker` may be desirable.
- **Decision**: Keep `in-process` inside `apps/api` as the default, while supporting:
  - `SOLVER_ENGINE=in-process` (default after parity gates; `legacy-http` retained only during Phase 1 parity verification, then deleted).
  - `SOLVER_EXECUTION_TARGET=api|worker` config switch so `apps/worker` can run the exact same `@slotly/solver` module without code changes if deployment scaling requires process isolation.
