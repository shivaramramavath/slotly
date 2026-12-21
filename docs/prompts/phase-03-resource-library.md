# PHASE 3: RESOURCE LIBRARY (faculty, subjects, rooms and labs)

Attach: `00-master-context.md`. PDF pages: Resource library (Faculty, Subjects, Rooms & Labs tabs), Add faculty, Faculty details, Add subject, Subject details, Add room, Laboratory details, Classroom details, Resource availability (faculty + rooms), Import (4 steps) + Export dialog, Archive and Restore dialogs, Resource changes.

## Goal
Reusable, tenant-scoped resource records with availability, workload, eligibility and fixed-room rules, plus a generic CSV import/export engine.

## Data model (one collection per kind, `kind` discriminator allowed)
- **Faculty**: facultyId (unique per institution, e.g. FAC-0112), name, email, phone, department, designation, facultyRoom?, qualifiedSubjectIds[], workload `{ minPeriods?, maxPeriods?, maxConsecutive? }` (periods per week), availability matrix, status (active / near limit (derived) / unavailable / archived), loginUserId? (link only).
- **Subject**: name, code (unique within program+semester scope), department, scope (program/class, year of study, semester/term), type (theory/laboratory/tutorial/seminar/practical/other), `periodsPerWeek`, `consecutivePeriods`, `sessionsPerWeek` (validate `sessions x consecutive == periodsPerWeek`, show the live check "1 x 2 = 2 periods, so this works"), requiredRoomType, requiredEquipment[], minCapacity?, electiveGroup?, eligibleFacultyIds[], status.
- **Room** (labs are rooms with a lab type; one record per physical space): name, number (unique within building), building, floor, capacity, ownerDepartment, type (classroom / laboratory / computer lab / science lab / seminar hall / faculty room / other), equipment[], availability matrix, fixedForSectionId? (+ term), status. **Faculty rooms are never used for teaching.**
- **Availability matrix**: days x periods taken from Institution Structure defaults. Break/lunch rows locked, non-working days greyed. Store as sparse "unavailable" cells to keep documents small.
- Every record has `v` (version), `archivedAt?`, `createdBy`, audit on write.

## Rules to enforce in the domain
- Only existing subjects can be chosen as faculty qualifications and vice versa. Qualified is not assigned.
- Min workload <= max workload. 20 periods ~ 17 hours at 50 min (display helper).
- Fixed classroom: one fixed room per section; used for regular theory classes only; strength vs capacity check (warn if strength > capacity, matching "CSE-A 62 vs Room 101 capacity 60"). Room 101 free in periods where the section has a lab. "Remove fixed assignment" supported.
- Archive: archived resources can't be used in new projects; list the places where the resource is used (drafts + periods, published = unchanged); drafts get flagged for review; nothing deleted; login access unchanged. Restore: re-check that department, subjects, availability still fit; warn on old 5-day availability.
- Hard delete only when unused, via a dependency check dialog (draw it).
- Resource status is separate from login status.

## Endpoints
CRUD + list (search, filters: department, designation, status, workload, type, building, owner), `GET /resources/:kind/:id/usage` (assigned classes current vs historical per project/term), availability get/put (institution default vs project override flag), archive/restore, bulk actions (set all available, mark day unavailable, copy to another day, reset).

## Import / export engine (generic, reused by People)
- 4 steps: Upload (file, add-new-only vs add-and-update), Map columns (source, destination, required/optional, mapped status), Preview (row labels Ready/Warning/Error/Duplicate with editable cells, counts), Summary (imported, updated, skipped, failed + downloadable error report).
- Implemented as BullMQ jobs: parse, stage rows in `import_rows`, validate (Zod per kind + referential checks like unknown subject = Warning, missing department = Error, FAC-ID duplicate = Duplicate, invalid email = Error). Errors cannot import. Duplicates are never created silently. Idempotent by import ID. Write-around caching (no cache fill on bulk writes).
- Optional AI column-mapping suggestion is deferred to Phase 9 behind `ILlmProvider`.
- Export dialog: category, department/status/type filters, format (CSV/XLSX), record count preview, async job and signed URL.

## Caching (phase P0 of the caching plan)
- Entity-per-key `inst:{i}:fac:{id}` with `v`; lists are ID indexes (sorted set per sort order) hydrated with `mget`. Write order: Mongo commit first, then `ICache.upsert` (CAS on `v`). If cache update fails, the write still succeeds and an outbox event schedules a repair. Archived/deleted become tombstones. Do NOT cache filtered list results, only entities + indexes.

## Frontend
Library list with 3 tabs (counts, footnotes, status chips, workload bars "17 / 20"), Add faculty (inline Faculty-ID duplicate error, qualified subjects from library only, workload steppers, separate Login access switch, availability matrix), Faculty details (summary cards, assigned classes current/historical with project switcher, weekly timetable placeholder wired in Phase 7, profile, activity), Add subject (live schedule check, no specific room chosen), Subject details, Add room (type selector, equipment chips, Fixed room card with strength-vs-capacity, availability), Laboratory details, Classroom details (fixed assignment, weekly grid legend: fixed class / other booking / free / unavailable), Availability workspace (faculty/room tabs, searchable list, bulk actions, institution default vs project override switch), Import flow, Export dialog, Archive / Restore dialogs, Resource changes screen (UPDATED notice with Review Changes / Update Project Snapshot / Keep Current Snapshot; wire to projects in Phase 4).

## Acceptance criteria
- Faculty ID uniqueness, subject code scope and sessions x consecutive checks are enforced in API and UI.
- A 142-row CSV import round-trips with exact counts from the PDF sample (134 / 2 / 6 / 0 skipped etc.) using the provided fixture.
- Fixed-room rules and the "faculty room is not a teaching room" rule exist in the domain, not only the UI.
- Concurrent edits to one faculty: the stale writer gets a version conflict error, cache never regresses (CAS test).

## Tests
Domain unit tests for every rule above; importer property tests (random messy CSVs never crash and never create duplicates); cache CAS race test; wrong-tenant tests; e2e for add faculty, import, archive/restore.
