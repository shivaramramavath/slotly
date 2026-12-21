# PHASE 7: COMPARE, TIMETABLE EDITOR (SOCKETS), FINAL VALIDATION, VERSIONS, PUBLISH, LIVE VIEWS

Attach: `00-master-context.md`. PDF pages: Compare options, Timetable view (hierarchy + weekly grid), Timetable editing (+ collapsed panel), Confirm move dialog, Final validation, Save version dialog, Versions and publishing, Publish confirmation, Published, Faculty/Student/Viewer homes (timetable rendering only).

## Goal
Take a valid alternative into a draft, edit it live with instant conflict feedback, run final validation, save versions, publish directly and push the published timetable to the right people.

## 7.1 Timetable domain
- `timetable_versions`: projectId, version (v1, v2...), status (Draft, Validated, Published, Archived), basedOn (runId + option), cells grid (store per section for size), locks, `rev`, validation summary, publishedAt/By. **Published versions are append-only and immutable.** Editing a published version creates a new Draft.
- `@slotly/ops` timetable ops: `moveCell`, `swapCells`, `splitSession`, `clearCell`, `lockCell`, `unlockCell`, `assignRoom`, `changeFaculty` (each with `schemaVersion`). `applyTimetableOps()` shared by browser, server and suggestion dry-runs. Inverse ops for undo/redo.
- Only valid options (hard violations = 0) can become a draft. Invalid ones are rejected server-side regardless of the UI.

## 7.2 `/editor` namespace (Socket.IO, Designers only, room `tt:{draftId}`)
- Events: C->S `ed:join {draftId,lastRev}`, `ed:ops {opId,baseRev,ops[]}` (ack `{rev, validation}` or `{error|conflict}`), `ed:drag:start/end {cell}` (soft lock), `ed:suggest {cell}` (valid slots for "Suggested · not saved"), `ed:checkpoint` ("Save changes"). S->C `ed:ops`, `ed:validation {errors,warnings,info}`, `ed:presence`, `ed:cell:locked`, `ed:status {rev}`, `ed:closed {reason}`.
- **Authoritative server validation on every move.** The client also runs `@slotly/validation` for instant green (valid slot) / amber (conflict) outlines while dragging. Conflict reasons are readable ("Dr. Rao busy · CSE-B", "Ms. Devi unavailable") and labelled Faculty conflict / Availability conflict / Room conflict.
- **Cross-section conflicts**: two Designers editing different sections may share Dr. Rao or Room 101. Keep a Redis occupancy index `occ:{draftId}:fac:{id}` / `occ:{draftId}:room:{id}` (hash-tag the draftId for Redis Cluster) updated by a **Lua script** that checks the target slot, writes occupancy, appends to the op log and bumps `rev` atomically. The index is a **rebuildable cache** of the op log, never truth. Process ops in order per draft.
- Op log `tt_ops` append is write-through (`w:majority`) before the ack. Grid materialization may be written behind. "Save changes" = named checkpoint barrier; Validate, Save version and Publish wait until the materialized state is durable.
- Locked cells are respected by moves, suggestions and re-solves. Never auto-move a locked slot (warn instead).
- Concurrency model: cell-level soft locks + server-authoritative conflicts. No CRDT.
- Revocation + kick behaviour same as the blueprint gateway.

## 7.3 Editor UI
Hierarchy tree on the left (status dots), weekly grid Mon-Sat with real period timings, break/lunch rows, merged 2-period lab blocks, free periods, NOW marker (use the institution time zone), Weekly / Daily / Faculty / Room tabs (build all four layouts: Daily = one day across sections, Faculty = one faculty across the institute, Room = one room across sections), top bar (Editing · N unsaved change, Saving/Saved, Cancel, Undo, Redo, Validate, Save changes), presence avatars, per-cell lock indicator, drag with ghost + valid/conflict outlines, **Confirm move** dialog (faculty free, section free, room free, within availability), right panel (Selected class, Suggestions with APPLY, Validation counts) collapsible to an icon rail with badges. Conflict colour: errors red, warnings amber, with text labels.

## 7.4 Compare, final validation, versions, publish
- **Compare options** (A/B/C cards with timetable thumbnail, metrics, recommended badge, invalid option disabled, Regenerate).
- **Final validation**: runs the final-stage rules on durable data: 12 hard rules, working days/periods match blueprint, fixed rooms kept, workload within max, locked slots respected, conflicts 0/0/0/0, errors / warnings / info. Any error blocks Save version.
- **Save version** dialog: name (v3 · Optimised), note, based on, validation result, "Publish after saving" off by default. Creates an immutable Validated version.
- **Versions & publishing**: list (v3 current, v2 Published, v1 Archived), compare v3 vs v2 (moved, faculty changed, rooms changed), Restore (creates a new draft), export (PDF, Excel, PNG, print), scope, read-only public link (off by default, revocable, unguessable token).
- **Publish** (Mongo transaction): confirmation dialog lists version, validation, sections, "Replaces v2 (will be archived)". Direct publish by the Designer, no approver. After commit: archive the previous Published, update project status Published, write audit, enqueue notifications (Faculty 142, Students 1,840, Viewers 9), emit `ed:closed {reason:'published'}`.
- **Published screen** (who published, when, replaced version, who is notified, create link, back to dashboard).

## 7.5 Live read-only delivery
- `/live` namespace for Faculty, Student, Viewer. They never join `/editor`. Room per audience scope (own section, own faculty id, shared viewer scope). Event: `pub:updated {projectId, version}`; clients refetch.
- **Publish without a cache miss**: worker builds per-section, per-faculty and per-room projections under versioned keys (`pub:{project}:v3:section:CSE-A`), then atomically flips `pub:{project}:current -> v3` via `ICache.swapPointer`. Refresh-ahead keeps them warm; CDN/ETag for exports.
- Authorization on read: Student = own section only; Faculty = classes where they teach (across departments, tagged by section/department); Viewer = only shared projects/terms/sections. Test that each role cannot fetch anything else by id guessing.
- Exports: PDF via Playwright print route (BullMQ job + object storage + signed URL), Excel via exceljs.

## Acceptance criteria
- Two Designers dragging cells that need the same faculty at the same slot: exactly one succeeds, the other gets a readable conflict ack.
- Invalid Option C cannot be opened as a draft even with a hand-crafted request.
- Publishing flips Faculty/Student/Viewer views without an empty or stale window; a published version cannot be modified through any endpoint.
- Final validation reads durable data (kill Redis before save, still correct).
- Undo/redo across clients stays consistent.

## Tests
Reducer property tests, Lua script race test, socket integration tests, publish transaction test, role-visibility matrix test, Playwright two-editor test, export snapshot tests.
