# Blueprint Canvas Caching Architecture

Every cache entry is namespaced by `institutionId`, carries a schema version (`v1`), uses compare-and-set (`expectedV`) on writes, tombstones on deletes/stale writes, and uses TTL with jitter as a safety net.

| Layer | Key Shape | Owner | Update Trigger | Lifetime | Failure Behaviour | Metrics |
|---|---|---|---|---|---|---|
| **Hot Blueprint Working Copy** | `inst:<instId>:bp:v1:hot:<bpId>` | `BlueprintCacheService` | `submitOps` / `undo` / `redo` after Mongo write-through | 600s + jitter | CAS mismatch tombstones key; rebuilt from `bp_nodes` + `bp_ops` tail | `hits`, `misses`, `casRejections` |
| **Per-Node Entity Cache** | `inst:<instId>:bp:v1:node:<bpId>:<nodeId>` | `BlueprintCacheService` | Tombstoned on `touchedNodeIds` patch | 300s + jitter | Recomputed from hot copy | `hits`, `misses` |
| **Derived Canvas Graph & Readiness** | `inst:<instId>:bp:v1:graph:<bpId>` | `BlueprintCacheService` + `BlueprintGraphService` | Tombstoned on ops; single-flight recompute on rev mismatch | 300s + jitter | Single-flight deduplicates concurrent stale reads | `recomputes`, `singleFlightSaved` |
| **Negative Lookup Cache** | `inst:<instId>:bp:v1:missing:<bpId>` | `BlueprintCacheService` | Missing blueprint lookup | 30s | Falls through to repo after expiry | `negativeHits` |
| **Permission Version (L1 + Redis)** | `permv:<userId>` | `AuthGuard` + `LiveRevocationService` | Role/membership/status change | Short + pub/sub sync | Socket disconnected (`bp:kicked`), HTTP 401 | — |
| **Web Client Offline & Query Cache** | `slotly:offline_ops:<bpId>` + React Query + ETag | `useBlueprintStore` + `CanvasWorkspace` | Local op + `bp:patch` socket event | Until synced / superseded | Discards ops older than server `rev` | — |
