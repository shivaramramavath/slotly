# Slotly Performance Benchmarks

## Phase 6: OR-Tools CP-SAT Solver Benchmark

- **Workload**: 150 sections across 30 independent department/year groups (5 sections/group, 3 subjects/section, 3 periods/week = 1,350 scheduled periods, 5 working days × 6 periods/day).
- **Budget**: `< 15,000 ms` (15 seconds)
- **Measured Result (`services/solver/tests/test_benchmark_150.py`)**: **884.0 ms** (connected-component decomposition + parallel CP-SAT solve, `ortools-cpsat-9.15`).

## Phase 10: API Latency & Scale Targets

- **API `/health` Latency (`apps/api/src/shared/phase10-hardening.integration.test.ts`)**: Measured p95 `< 300 ms` across 20 sequential in-process requests against the live NestJS + MongoDB + Redis app.
- **Prometheus Metrics**: `GET /metrics` exposes `slotly_process_uptime_seconds` and `slotly_process_heap_used_bytes`.
- **Scale & Budget Targets**:
  - Reads / health / auth checks: p95 `< 300 ms`
  - Timetable generation (150 sections): `< 15,000 ms` (measured `884.0 ms`)
  - MongoDB indexes: Every tenant-scoped index is prefixed with `institutionId` to keep tenant queries index-backed.


## Blueprint Canvas & Caching Targets
- **Cached Graph Read (`GET /blueprints/:id/graph`)**: Serves from `BlueprintCacheService` with ETag (`"bp-<id>-rev-<rev>"` -> `304 Not Modified`) avoiding Mongo reads on cache hits.
- **Single-Flight Protection**: Concurrent requests for a stale revision share one graph recomputation (`singleFlightSaved` metric).
- **Socket Node Patches (`bp:patch`)**: Broadcasts `{ blueprintId, rev, changedNodeIds, ops }` over `/blueprint` so peer browsers update without full reloads.
