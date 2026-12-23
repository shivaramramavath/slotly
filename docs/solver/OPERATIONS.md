# In-Process Solver Operations Guide

## 1. Architecture
Timetable generation runs inside the Node.js process group via `@slotly/solver` (`SolverThreadPool` + `ConstraintPropagationEngine`), backed by `node:worker_threads` so CPU-bound search never blocks the HTTP/Socket.IO event loop.

## 2. Configuration (`packages/config/src/schemas/solver.schema.ts`)
| Variable | Default | Purpose |
|---|---|---|
| `SOLVER_ENGINE` | `in-process` | Uses `@slotly/solver` directly (`InProcessSolverAdapter`). |
| `SOLVER_EXECUTION_TARGET` | `api` | `api` runs solves in the API's worker-thread pool; `worker` offloads to `apps/worker` using the same `@slotly/solver` package. |
| `SOLVER_POOL_SIZE` | `2` | Number of worker threads in the solver pool (`1..32`). |
| `SOLVER_MAX_QUEUE_SIZE` | `32` | Maximum pending jobs in the in-process pool queue before rejecting with `SolverQueueFullError`. |
| `SOLVER_MAX_PER_INSTITUTION` | `2` | Maximum concurrent/queued solves per institution (`1..16`). |
| `SOLVER_WORKER_MAX_MEMORY_MB` | `512` | Per-worker V8 `maxOldGenerationSizeMb` limit (`128..4096`). |
| `SOLVER_TIMEOUT_MS` | `30000` | Default solve timeout in milliseconds. |
| `SOLVER_MAX_ALTERNATIVES` | `3` | Default number of candidate timetables generated per run. |
| `SOLVER_DEFAULT_SEED` | `42` | Default deterministic RNG seed. |

## 3. Health, Readiness & Metrics
- `GET /ready`: includes `checks.solver = "in-process"` and `solver` pool stats (`poolSize`, `activeWorkers`, `busyWorkers`, `queuedJobs`, `completedJobs`, `failedJobs`, `cancelledJobs`, `eventLoopLagMs.{p50,p95,p99,max}`).
- `GET /metrics`: exposes Prometheus metrics:
  - `slotly_solver_pool_workers_active`
  - `slotly_solver_pool_workers_busy`
  - `slotly_solver_pool_queued_jobs`
  - `slotly_solver_pool_completed_jobs`
  - `slotly_solver_event_loop_lag_p95_ms`

## 4. Graceful Shutdown & Crash Recovery
- On `SIGTERM`/`SIGINT`, NestJS triggers `InProcessSolverAdapter.onModuleDestroy()` (and BullMQ worker close in `apps/worker`), calling `SolverThreadPool.shutdown()` to reject new jobs, disable `monitorEventLoopDelay`, and terminate worker threads.
- If a worker thread crashes or hits `workerMaxMemoryMb`, its active job is rejected and `SolverThreadPool` automatically spawns a replacement worker.
