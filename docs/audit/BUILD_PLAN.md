# Slotly Feature Build-Out Plan (`BUILD_PLAN.md`)

**Date:** 2026-12-22
**Order of execution:** Strictly by dependency, starting with **2.1 Resource Library Foundation**, finishing each slice to the Definition of Done (domain, API, UI, unit + integration + E2E verification) before moving to the next.

## Slice 1 — Resource Library Backend Foundation (`packages/contracts` + `apps/api`)
- **Contracts (`packages/contracts`)**:
  - Add `UpdateFacultySchema`, `UpdateSubjectSchema`, `UpdateRoomSchema` (with `expectedV` for optimistic concurrency).
  - Add `ResourceListQuerySchema` (`search`, `department`, `type`, `building`, `status`, `workloadBand`, `includeArchived`, `sortBy`, `sortDir`, `page`, `limit`) and `PaginatedResourcesResponse`.
  - Add `ResourceArchiveImpact` & `ResourceChangeNotice` schemas.
- **API (`apps/api/src/modules/resources`)**:
  - Implement `PATCH /resources/faculty/:id`, `PATCH /resources/subject/:id`, `PATCH /resources/room/:id` with `expectedV` conflict (`409`), domain rule enforcement (`FacultyIdUnique`, `MinNotAboveMax`, `SessionsTimesConsecutiveEqualsPeriods`, `BuildingNumberUnique`), cache invalidation/update-in-place, draft `needsReview` flagging on subject/availability changes, and audit log entries.
  - Implement `POST /resources/subject/:id/duplicate`.
  - Upgrade `GET /resources/:kind` to support pagination, sorting, and filtering (returning `{ items, total, page, limit }` while preserving backward-compatible query options or updating web consumers).
  - Upgrade `GET /resources/:kind/:id/usage` to return affected drafts count, periods count, and restore pre-checks.
  - Implement `GET /resources/changes` & `POST /resources/changes/:projectId/decide` (keep or update project snapshot) so `/resources/changes` is 100% real.
  - Unit & integration tests (including wrong-tenant access `404`/`403` and `409` version conflicts).

## Slice 2 — Resource Library List, Faculty/Subject/Room Add & Edit, and Details UI (`apps/web`)
- Build `apps/web/src/features/resources/api/resources.api.ts` & TanStack Query hooks (`useResourcesQuery`, `useResourceDetailQuery`, mutations updating cache in place).
- Upgrade `ResourcesLibraryView` using `TanStackDataTable` (`shared/ui/tanstack-table.tsx`) + `DataBoundary` (loading, empty with primary CTA, error with retry + requestId, success), search, department/status/type/workload filters, archived toggle, sorting, pagination, row actions (view, edit, duplicate subject, archive/restore), and bulk archive.
- Upgrade `new-resource-view.tsx` + add edit mode (`/resources/[kind]/[id]/edit` or inline edit drawer/tab on `/resources/[kind]/[id]`) with `react-hook-form` + `zodResolver`, live `sessions * consecutive === periods` check, eligible faculty / qualified subjects pickers, fixed classroom strength vs capacity warning, and availability matrix bulk actions (`set_all_available`, `mark_day_unavailable`, `copy_day`, `reset`).
- Upgrade `/resources/[kind]/[id]` details page: summary cards, profile, weekly timetable/availability grid, compatible subjects / eligible faculty, archive impact dialog, restore dialog.

## Slice 3 — Availability Workspace, Resource Changes & CSV Import/Export (`apps/web` + `apps/api`)
- Upgrade `/resources/availability`: searchable left list with available/off counts, matrix editor with Structure-locked breaks/lunch/non-working days, bulk actions (`mark_day_unavailable`, `copy_day`, `set_all_available`, `reset`), and clear institution-default vs project-override selector.
- Replace `/resources/changes` stub with real `GET /resources/changes` + Keep / Update Snapshot actions.
- Upgrade `/resources/import`: remove hardcoded sample CSV from runtime state (clean empty dropzone), support editable preview cells, background job status polling, and downloadable error report; add Export dialog with category, filter, format (`csv` / `xlsx`), and record count preview.

## Slice 4 — Downstream Completeness & Verification
- Audit and complete any remaining `Partial` items in People, Projects/Templates, Blueprint/Canvas, Constraints/Validation, Generation/Editor/Publish, Role Homes, Analytics, and Super Admin.
- Update `docs/audit/FEATURE_MATRIX.md` and `docs/audit/PROGRESS.md` after each slice.
- Run full monorepo `build`, `lint`, `typecheck`, `lint:boundaries`, `ci:gates`, `test:unit`, and route/role verification.
