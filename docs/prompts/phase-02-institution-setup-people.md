# PHASE 2: INSTITUTION SETUP, STRUCTURE, SETTINGS, PEOPLE

Attach: `00-master-context.md`. PDF pages: setup wizard (steps 1 to 4, all four step-2 variants, review, created), dashboard setup-incomplete states, Institution settings (+ transfer and delete dialogs), Institution structure (college + school), "How defaults flow", People (all tabs), Suspend dialog, Last-Designer warning, Add person flow (role, designer, faculty, student, viewer, review, sent), Roles and permissions, Audit log.

## Goal
A Designer can complete the first-time wizard, manage the single Institution Structure with timetable defaults, manage institution identity and ownership, and manage every person and role.

## Backend

### Institution Structure (single source of truth)
- Document: `institutionId`, `type` (university/college/school/coaching/sectionsOnly/custom), ordered `levels[]` each `{ key, label (renamable), required, enabled }`, academic year, current term, `structureNodes` (department, program, year-of-study, semester, class, course, section, batch, with strength on sections/batches), and **timetableDefaults** `{ workingDays[], dayStart, periodsPerDay, periodDuration, timings[] (period/break/lunch with duration, order) }`.
- Rules: Institution and the unit that gets a timetable (Section / Batch for coaching) are required; others optional. Presets set levels in one tap. School shows only Class > Section (+ optional Batch). Coaching: Course > Batch (+ optional Section). Custom: rename levels, keep the original name beside the new one.
- Timings: editing an earlier period recalculates later ones. Validate no overlap, positive durations, at least one period, at least one working day. Sunday shown but non-working by default.
- Saving defaults returns a **diff** (the "Update defaults" dialog): new projects inherit, existing projects keep their values, published never change. Existing projects receive an UPDATED flag (store `defaultsVersion`; projects compare against it in Phase 4).
- Structure edits that remove a node used by a project are blocked with a clear message.

### First-time wizard
- Persist wizard state per institution (`setupProgress`: step statuses). Resume any time ("Save and finish later"; "Leave setup").
- Step 1 institution profile (name, short code, type, address, contact email/phone, optional website). **No working days or periods here.**
- Step 2 structure (4 variants chosen by type) writes the Institution Structure. Live preview tree from the same data.
- Step 3 resources: counts per category come from the Resource module (Phase 3). Build the screen with real counts, "Import CSV" and "Add manually" deep-linking into Phase 3 screens. Skip allowed.
- Step 4 first project: create a **Draft** project via the Projects module (Phase 4). Until that exists, build the form + review screen against a stubbed use case behind a port, and wire it in Phase 4.
- Dashboard states: setup incomplete (2 of 4), first project created (3 of 4), complete (card disappears).

### Institution settings
Profile edit, ownership transfer (only to another active Designer; transaction swaps `ownerUserId`; checkbox confirm; audit), backup export job (BullMQ to object storage, signed URL), delete institution (typed-name confirmation; **soft delete with a 14-day grace period** and restore; hard purge by cron after grace; audit). Defaults are NOT here, only a card linking to Institution Structure.

### People management
- Endpoints for list (tabs: All, Designers, Faculty, Students, Viewers), search (name, email, ID), filters (role, department, section, status), per-role columns.
- Statuses: Active, Invited, Invitation expired, Suspended, Inactive. Actions by status: Resend, Revoke, Suspend, Reactivate, Change role, Remove membership (each with a confirmation dialog; draw all of them even where the PDF shows only two).
- Add person (4-step): role, details, review, sent. Designer (name, email, message, expiry). Faculty (pick an existing profile **without** a login; links `facultyProfileId`; never re-asks subjects or availability; "Create faculty" link to Phase 3). Student (roll number, program/class, year of study, semester if applicable, section from the structure). Viewer (published projects, term, sections/groups; read-only scope).
- Invitations created here use the Phase 1 entity and Brevo outbox. Resend rotates the token. Revoke invalidates it.
- Import CSV for people with the same 4-step import component (build the generic importer in Phase 3 and reuse; for now leave a hook).
- Guards: cannot remove/suspend the last Designer (return the typed error that renders the warning dialog); owner cannot leave without transfer; Designers cannot change their own role; Designers can only invite the four institution roles.
- Student strength vs sections: **sections hold a `strength` used by the Blueprint; People list shows enrolled students.** Do not auto-sync. Show both and a notice when they differ (open question logged in `docs/GAPS.md`).

### Roles and permissions, audit log
- Read-only roles matrix generated from the CASL ability definitions (single source) so the screen can never drift from enforcement.
- `audit_log`: actor, action (enum), target, before/after summary, ip, requestId. Filter by actor and date range, export CSV (async job for large ranges). Never write-behind.

## Frontend
Wizard frame (step list with Done/In progress/Not started, progress bar, saved indicator, Back/Continue, Skip only where allowed), all four step-2 variants, review screen, "project created" screen, Institution settings + two dialogs, Institution Structure (college + school) with concept cards, hierarchy list with switches/rename/drag reorder, live preview, defaults card, timings editor with add/remove/reorder, "Update defaults" dialog, "How defaults flow" explainer, People (all tabs + dialogs), Add-person flow, Roles page, Audit log.

## Acceptance criteria
- Changing a level name updates the wizard preview, structure page and (later) Blueprint labels from one source.
- Saving defaults never alters an existing project; the diff dialog shows exact before/after.
- Deleting an institution is soft, restorable for 14 days, and blocks all logins immediately.
- Removing the last Designer is impossible through every path (UI, API, import).
- The Roles matrix test fails if the CASL rules and the displayed matrix diverge.

## Tests
Structure validation matrix per institution type; timing recalculation; ownership transfer transaction; invitation lifecycle with fake email; People filters; e2e for the whole wizard.
