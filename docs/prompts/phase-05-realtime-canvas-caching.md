# PHASE 5: REALTIME BLUEPRINT (Socket.IO), CANVAS MODE, AUTOSAVE, CACHING P1

Attach: `00-master-context.md`. PDF pages: Blueprint Canvas (college, school, with AI chat, with save-as-template dialog, collapsed panel states).

## Goal
Make Guided and Canvas two live views of one Blueprint over Socket.IO with reliable autosave, instant sync, offline replay, and the first caching optimisations. The AI chat panel UI is built here but wired to a stub; the real agent is Phase 9.

## Backend: `/blueprint` namespace (behind `IRealtimeBroadcaster`)
- **Handshake**: short-lived access token; middleware verifies user, institution membership, role (Designer only), status; rejects suspended. Origin allowlist. WebSocket-only transport behind a sticky load balancer.
- **Events**
  - C->S `bp:join { blueprintId, lastRev }` : authorize, join room `bp:{id}`, ack with missed ops since `lastRev` or a full snapshot if the gap is large.
  - C->S `bp:ops { opId, baseRev, ops[] }` : acked `{ rev }` or `{ error }`. Idempotent by `opId`.
  - C->S `bp:select`, `bp:presence` : which node a Designer is looking at.
  - S->C `bp:ops { rev, ops, origin: 'user'|'ai', actorId }`, `bp:status { rev, persistedRev? }`, `bp:validation { summary }`, `bp:preview { proposalId, ops }`, `bp:preview:clear`, `chat:token`, `chat:proposal`, `gen:progress`.
- **One commit path**: the gateway calls the same application command service as `POST /blueprints/:id/ops`. HTTP is the fallback when the socket is down.
- **Ordering**: ops processed per blueprint in order (actor/queue keyed by blueprintId). The op log append is write-through before the ack (Phase 4 rule). A gap in `rev` on the client triggers a resync request.
- **Revocation**: re-check membership on every `bp:ops` using the L1 `permVersion`; honour the Phase 1 "kick" message by disconnecting.
- **Limits**: per-socket rate limit, max batch size and payload size, heartbeat, backpressure.
- **Validation push**: after each commit, debounce 300 ms, run `@slotly/validation` (blueprint stage), emit `bp:validation { readiness, blocking, warnings, optional, issues[] }`.
- **Multi-node**: Socket.IO Redis adapter. Room membership shared.

## Client sync engine (`apps/web`)
- A single Blueprint store (Zustand or similar) holds `{ state, rev, pendingOps[], status }`. **Guided and Canvas both read this store.** `applyOps` from `@slotly/ops` runs locally for instant feedback (optimistic), then reconciles on ack/broadcast. Rebase pending ops when a remote op arrives.
- Autosave loop: edit -> apply locally -> coalesce 800 ms -> `bp:ops` -> ack. Top bar shows `Saving...`, `Saved`, `Offline, will sync`, `Conflict, resolving`. Offline queue in IndexedDB, replayed on reconnect with `lastRev`.
- Conflict handling: on `STALE_REV` fetch missed ops, rebase, retry once, else show a non-blocking "someone changed this node" toast.
- Undo/redo = per-user inverse ops sent as normal ops.

## Canvas UI (React Flow)
- Node types and rows (level rail on the left: INSTITUTION, DEPARTMENT, PROGRAM, YEAR OF STUDY, SEMESTER, SECTION, BATCH with "optional" tags; school variant: INSTITUTION, CLASS, SECTION, BATCH optional/off). Rails and labels come from the Institution Structure labels.
- Node card: type, name, one-line summary (e.g. "62 students"), status dot, thin progress bar, warning badge count; selected node glows with handles and a floating toolbar (Add child, Duplicate, Collapse, Delete); collapsed pill "+2 sections >"; connection ports.
- Floating palette (cards per node type with counts; optional levels dashed; existing singletons dimmed) draggable onto the canvas. Drop creates ops (`addSection` etc.) validated by parent-child rules.
- Legend (Complete / Attention / Blocked) top-left; readiness card top-right (78%, 2 blocking, 2 warnings) fed by `bp:validation`.
- Bottom-middle toolbar: undo, redo | select, pan, search nodes | zoom out, %, zoom in | fit, auto layout, fullscreen | more (...).
- Layout positions in `bp_layout` (separate from data). Auto-layout deterministic (dagre/elk) and stored.
- Right panel: breadcrumb path, status chip, configuration %, progress pills, tabs General / Resources / Constraints / Checks (draw all four tabs, not only Resources), inherited-settings line with "View", subject list with h/wk and faculty, faculty pool bars, rooms (fixed highlighted), Auto-fill, Reset, Save changes. **Collapsible** to an icon rail (General, Resources, Constraints, Checks with badge, Slotly AI) with an expand button; canvas re-centres.
- Presence: avatars of other Designers viewing the node.
- Same data as Guided: add a test that renders both from one fixture and asserts identical numbers (CSE-A 62, CSE-B 55, batches 31 + 31).
- Chat panel UI (header, context chip "3rd Semester selected", user bubble, assistant bubble with checks list, Proposed changes card "Not applied" with checkmarks, Preview on canvas switch, Reject / Accept all, follow-up chips, input with @context chip). In this phase it talks to a **scripted `FakeLlmProvider`** that returns the "create three sections" proposal, so the ghost nodes, accept and reject flows are testable end to end. Ghost nodes render from `bp:preview` (dashed outline) and are never persisted until accept.

## Caching P1
- Hot working copy of the blueprint state in Redis for active rooms (read-through, rebuilt from Mongo + op log tail). It is a **cache of the log**, never the source of truth.
- Refresh-ahead + L1/L2 for permissions and structure (L1 in-process LRU synced via pub/sub carrying `{ key, v, value }`, CAS into L1). Permissions: short TTL + `permVersion`, pushed immediately on change.
- Write-behind (BullMQ, debounced per blueprint) only for the materialized `bp_nodes` view and for read marks / last-seen / usage counters.
- Metrics: hit ratio per pattern, CAS rejections, write-behind lag, socket ack latency.
- Reconcile cron (every minute): compare op log `rev` with materialized view `persistedRev`, repair drift.

## Acceptance criteria
- Two browsers: edit in A appears in B within ~300 ms; edit in Guided appears on Canvas and vice versa.
- Kill the network, make 10 edits, reconnect: all apply in order, no duplicates (idempotent opIds).
- Accepting the fake AI proposal produces `bp:ops { origin: 'ai' }` and the canvas highlights changed nodes; rejecting clears ghosts and writes nothing.
- Suspending a Designer disconnects their socket and further ops fail.
- No acked op is ever lost after `kill -9` of API and Redis (chaos test).

## Tests
Gateway integration tests with socket.io-client (join, replay, gap resync, stale rev, rate limit, kick), reducer + store tests, Playwright two-browser sync test, offline replay test, chaos test.
