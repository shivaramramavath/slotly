# PHASE 4: PROJECTS, SNAPSHOTS, OPS ENGINE, VALIDATION PACKAGE, GUIDED BLUEPRINT

Attach: `00-master-context.md`. PDF pages: Projects list, New project, Templates (private/public/actions/preview/save dialog), Blueprint Guided (college steps 1-4, school steps 1-4), Advanced settings, Automatic assignment, Missing-subject dialog, Blueprint validation (blocked/ready), Resource changes.

## Goal
Create projects from an immutable snapshot, edit the Blueprint through a typed, versioned **ops engine** (REST for now), validate it with the shared rule package, and ship the whole Guided mode. Realtime comes in Phase 5.

## 4.1 Projects
- `projects`: name, institutionId, term, academic year, scope (department/program/year of study/semester/sections, or class/sections for school), startFrom (blank / template / past term / structure), status (Draft, In Progress, Ready to Publish, Published, Archived), `defaultsVersion`, createdBy.
- **Create project** (Mongo transaction): create project + `project_snapshots` (structure subset, timetable defaults, resources in scope, availability, strength) + empty `blueprint_meta`. Snapshots can exceed 16 MB at scale: chunk into `project_snapshot_chunks` or store in object storage with a hash + pointer. Snapshots are immutable and versioned (`s1, s2...`).
- Inherited vs override: the New project screen tags every setting INHERITED or PROJECT OVERRIDE (Mon-Fri / 7 periods example) with Reset. Overrides never touch institution defaults.
- UPDATED notices: when institution defaults or resources change after the snapshot, the project shows UPDATED with Keep / Apply (Apply = create the next snapshot version, re-run validation, flag locked slots that became invalid; never move them).
- Projects list with status filters and cards; Duplicate; Archive.
- Wire up wizard Step 4 and the dashboard states from Phase 2.

## 4.2 `packages/ops`: the only way to change a Blueprint
- Op union (each with `schemaVersion`, `opId`, `actorId`, `ts`): setScope, setStrength, addSection, removeSection, renameSection, splitSection, mergeSections, addBatch, setCurriculumSource, addSubject (link existing only), removeSubject, setPeriodsPerWeek, assignFaculty, assignRoom, setFixedRoom, setElectiveGroup, setProjectOverride, setAdvanced*, createNodeLayout (canvas position, separate collection).
- `applyOps(state, ops) -> { state, inverseOps, touchedNodeIds }` pure and deterministic. Property-based tests: apply then inverse returns the original state; applying a batch equals applying ops one by one.
- Op log in `bp_ops` is **write-through (w:majority) before the ack**, append-only. State in `bp_nodes` (one document per node) is the materialized view and may be written behind. Upcasters for old `schemaVersion`.
- Revision: `blueprint_meta.rev` increments per accepted batch. Stale `baseRev` returns 409 `STALE_REV` with `currentRev`. Process ops **in order per blueprint** (queue/actor keyed by blueprintId). Idempotent by `opId`.
- `POST /blueprints/:id/ops { baseRev, ops }`, `GET /blueprints/:id` (state + rev), `GET /blueprints/:id/ops?since=rev`, `POST /blueprints/:id/undo|redo` (per-user inverse ops that become new revs).

## 4.3 `packages/validation` (rule engine)
- Registry: each rule has `id`, `severity` (error/warning/info), `stage` (blueprint / candidate / final), `evaluate(snapshot, state) -> Issue[]`. Issue = `{ ruleId, severity, group, message, entityRefs, suggestedFixes[] }`.
- Blueprint-stage rules for this phase: scope complete, strength set, room capacity vs strength (warning), curriculum has required subjects (missing "Project work" = blocking, never auto-added), every required subject has an eligible and assigned faculty (blocking), faculty near limit (warning), faculty qualified, room type/equipment match, elective group missing (optional info), archived resource used (flag).
- Readiness percentage = weighted share of valid required items, not "fields filled". Counts: blocking / warnings / optional.
- Runs identically in browser (instant) and server (authority). Server run result is stored in `validation_runs` with the blueprint `rev` it validated; a later change marks it stale.

## 4.4 Guided Blueprint (4 steps, same on college and school)
1. **Academic setup**: scope selectors from the structure, academic period block (year / term / year of study / semester kept separate), strength table with Previous vs Current, UPDATED tag, per-row room-capacity check, add/split/merge/rename/remove sections.
2. **Subjects & curriculum**: curriculum source (existing / past term / create new), change summary (NEW / REMOVED / UPDATED / INHERITED), subjects in periods per week with session requirement, "Missing: X" card (Select existing / Create new subject opens the library and returns / Remove from project). Never add a subject silently.
3. **Resources**: Faculty tab (assignment table with workload "17 / 20 periods", availability "32 / 36", status chips Reused / Auto-assigned / Assigned manually / Unassigned / Not eligible / Required) and Rooms & Labs tab (capacity / strength, equipment, fixed rooms kept, general-purpose / specialist / laboratory rules explainer).
4. **Review & finish**: Blocking (Resolve/Assign buttons deep-link to the step), Needs attention (warnings + optional), Ready list, "Validate Blueprint".
- Right rail: readiness card, missing information list, collapsed Advanced settings. Header: Guided | Canvas switch (Canvas disabled until Phase 5), autosave indicator, Save as template, Reset changes, Save changes.
- School variant: classes 6-10, sections A/B/C, 8 periods x 40 min, max 30 periods per teacher, shared science lab.
- **Automatic assignment** (`AutoAssignService`, deterministic, uses `ISolver`-independent greedy/CP helper): for each unassigned subject propose faculty by qualification, availability in the needed periods, remaining workload, fixed assignments, department. Every proposal returns a **factual reason string built from data** ("qualified, available, 14 of 20 periods used"). No eligible faculty = no proposal (Required status), never an unqualified pick. Review screen with Apply N assignments.
- **Advanced settings** (optional): constraint limits (links to Phase 6 constraints screen later), subject groups (electives, optional, shared), shared labs, working days / half-day / special days / no-class ranges (project overrides), fixed assignments, hard vs soft explainer.
- **Blueprint validation screens**: blocked (generation locked, "No timetable has been generated") and ready (92%, 0 blocking, warnings still visible, 3-stage strip: Blueprint validation / Generation / Final validation).

## 4.5 Templates
Private / Institution / Public visibility; preview (read-only structure tree + what is copied: structure and inherited constraints, NOT faculty/subjects/rooms); save-as-template dialog (include structure always, constraints, optional resource assignments off by default); public submissions go to a review queue handled by Super Admin later (store status only now); Use template creates a project; actions menu (Preview, Rename, Duplicate, Share, Export blueprint, Delete). Draw rename inline and delete confirmation.

## Caching
Read-through for structure + defaults + resource entities (from Phase 3). Blueprint state is **not** cached in Phase 4 (Mongo only). Phase 5 adds the hot working copy.

## Acceptance criteria
- Same op sequence from two clients yields the same state and the same rev order.
- Undo then redo returns the identical state; log is append-only.
- Missing "Project work" blocks validation; adding it clears the issue and readiness goes 78% -> 92% like the PDF.
- Changing institution defaults shows UPDATED in existing projects, never silently alters them.
- Auto-assign never selects an unqualified or unavailable faculty (property test).
- Guided numbers match the PDF samples when seeded (CSE-A 62, CSE-B 55, Dr. Rao 17/20).

## Tests
Reducer property tests, validation rule unit tests with golden fixtures (`packages/validation/fixtures/*.json`, input snapshot to expected issues; **these fixtures are shared with the solver tests in Phase 6**), snapshot immutability, e2e Guided flow college + school.
