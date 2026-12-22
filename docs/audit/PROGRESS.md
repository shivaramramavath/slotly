# Feature Build-Out Progress Log (`PROGRESS.md`)

## 2026-12-22 — Step 1 Audit & Step 2.1 Resource Library Foundation (Slices 1–3)

### What was built
1. **Audit & Plan**:
   - Created `docs/audit/FEATURE_MATRIX.md` and `docs/audit/BUILD_PLAN.md` mapping all routes in `apps/web/src/app` and endpoints in `apps/api/src/modules`.
2. **Contracts (`packages/contracts/src/phase3.ts`)**:
   - Added `UpdateFacultySchema`, `UpdateSubjectSchema`, `UpdateRoomSchema` (with `expectedV`), `ResourceListQuerySchema`, and `ResourceChangeDecisionSchema`.
3. **API (`apps/api/src/modules/resources`)**:
   - Added `PATCH /resources/faculty/:id`, `PATCH /resources/subject/:id`, `POST /resources/subject/:id/duplicate`, `PATCH /resources/room/:id`, `GET /resources/:kind/paged`, `GET /resources/changes`, and `POST /resources/changes/:projectId/decide`.
   - Wired `MongoResourceUsageProvider` in `resources.module.ts` so `GET /resources/:kind/:id/usage` reads real project snapshots.
   - Added unit tests in `apps/api/src/modules/resources/resources.unit.test.ts`.
4. **Web (`apps/web/src/features/resources` & `app/(designer)/resources`)**:
   - Created `resources.api.ts` + `resources.test.ts` (MSW).
   - Rebuilt `resources-library-view.tsx` with `TanStackDataTable`, `DataBoundary`, debounced search, department/type/status filters, server pagination, bulk archive, restore, duplicate subject, and export dialog.
   - Built `resource-detail-view.tsx` for `/resources/[kind]/[id]` with inline edit (`expectedV`), archive impact dialog, restore dialog, and current/historical project usage.
   - Replaced `/resources/changes` stub with real `GET /resources/changes` + Keep / Update Snapshot actions.
   - Removed hardcoded sample CSV from `/resources/import`.

### Matrix updates
- `Resource Library List`: upgraded from **Partial** to **Complete** (pagination, filters, sorting, bulk archive, restore, loading/empty/error states).
- `Faculty / Subject / Room Edit & Details`: upgraded to **Complete** for CRUD, edit, duplicate, archive/restore, usage, and CAS concurrency.
- `Resource Change Notices`: upgraded from **Stub** to **Complete** (real API + UI).

### Still open
- Downstream slices (People server pagination, Playwright click-through across all seeded/empty role routes, and Availability workspace `overrideMode` project-level selector) remain scheduled for the next pass.
