# Slotly Feature Completeness Matrix (`FEATURE_MATRIX.md`)

**Date:** 2026-12-22
**Audit basis:** `apps/web/src/app/**`, `apps/api/src/modules/**`, `apps/worker/src/**`, `packages/contracts/src/**`, `docs/ui/slotly-screens.pdf`, and `docs/prompts/*`.
**Status definitions:**
- **Complete**: Meets the full Definition of Done (route & nav, real DB persistence, all controls working, server-enforced rules, loading/empty/error/success states, security/audit, pagination/caching, unit+integration+E2E tests, design match).
- **Partial**: Core flow works with real API & DB, but misses listed DoD items (e.g. pagination, edit/restore, loading/error states, tests, or secondary controls).
- **Stub**: Route/page or endpoint exists but returns static/unconnected data or placeholder UI.
- **Missing**: Not present.

## 1. Access & Account Settings
| Feature | Web Route | Web Status | API Endpoints | Persistence & Rules | Tests | Overall | Evidence |
|---|---|---|---|---|---|---|---|
| Sign-up & Email Verification | `/signup`, `/verify-email` | Working | `POST /auth/signup`, `POST /auth/verify-email`, `POST /auth/resend-verification`, `POST /auth/change-pending-email` | Mongo `users`, `institutions`, `memberships`, `outbox` | Unit + Integration | **Complete** | `auth-registration.service.ts`, `verify-email/page.tsx` |
| Login & Logout | `/login` | Working | `POST /auth/login`, `POST /auth/logout`, `POST /auth/refresh` | Argon2id, progressive lockout, rotating refresh | Unit + Integration | **Complete** | `auth-password.service.ts`, `login/page.tsx` |
| Google OAuth | `/login`, `/signup/complete-google` | Working | `GET /auth/google/start`, `/callback`, `POST /signup-complete`, `POST /link`, `DELETE /` | PKCE + state in Redis, `identities` | Unit + Integration | **Complete** | `google-oauth.service.ts`, `google-oauth.controller.ts` |
| Invitations (Accept) | `/invitations/[token]` | Working | `GET /invitations/:token`, `POST /invitations/accept` | 7-day expiry, fixed role | Unit + Integration | **Complete** | `auth-invitation.service.ts` |
| Reset Password & Account Status | `/forgot-password`, `/reset-password`, `/account-status`, `/forbidden` | Working | `POST /auth/forgot-password`, `POST /auth/reset-password` | Hashed 1h token, revokes sessions | Unit + Integration | **Complete** | `auth-password.service.ts` |
| Switch Institution | `/switch-institution` | Working | `GET /me`, `POST /session/switch` | `permVersion` check | Unit + Integration | **Complete** | `auth-session.service.ts` |
| Profile, Security (2FA) & Notification Prefs | `/settings/profile`, `/settings/security`, `/settings/notifications` | Working | `PATCH /settings/profile`, `POST /settings/change-password`, `/settings/2fa/*`, `GET/PATCH /settings/notifications` | TOTP encrypted at rest, session revoke | Unit + Integration | **Complete** | `auth.controller.ts` |

## 2. Setup & Institution
| Feature | Web Route | Web Status | API Endpoints | Persistence & Rules | Tests | Overall | Evidence |
|---|---|---|---|---|---|---|---|
| Setup Wizard (Steps 1–4) | `/setup` | Rebuilt Step 1 + shell | `GET /setup/wizard`, `GET /setup/wizard/check-short-code`, `PATCH /setup/wizard/draft`, `POST /setup/wizard/step-1..4` | Mongo `institutions.setupProgress`, `expectedVersion` conflict, unique `shortCode`, owner-only | Unit + MSW | **Partial** | `setup-wizard-view.tsx`, `tenancy.service.ts` (Step 2–4 lack dedicated Playwright E2E) |
| Institution Structure & Defaults | `/setup/structure` | Working | `GET /structure`, `GET /structure/preset`, `PUT /structure` | Versioned defaults, diff preview | Unit + Integration | **Partial** | `institution-structure-view.tsx`, `structure.service.ts` |
| Institution Settings | `/settings/institution` | Working | `GET/PATCH /institution/settings`, `POST /institution/ownership/transfer`, `/backup`, `/delete`, `/restore` | Owner transfer, 14-day soft delete grace | Unit + Integration | **Complete** | `institution-settings-view.tsx`, `tenancy-lifecycle.service.ts` |

## 3. People & Access Control
| Feature | Web Route | Web Status | API Endpoints | Persistence & Rules | Tests | Overall | Evidence |
|---|---|---|---|---|---|---|---|
| People List, Add, Actions | `/manage/people` | Working | `GET /people`, `POST /people/invite`, `POST /people/:id/resend`, `revoke`, `suspend`, `reactivate`, `remove`, `PATCH /role` | Last Designer guard, 7-day invite | Unit + Integration | **Partial** | `manage-people-view.tsx`, `people.service.ts` (no server pagination/bulk import UI) |
| Roles & Permissions Matrix | `/manage/roles` | Working | `GET /roles/matrix` | Single `permissions.catalog.ts` | Unit | **Complete** | `roles-matrix` |
| Audit Log & Export | `/manage/audit` | Working | `GET /audit-logs`, `GET /audit-logs/export` | Tenant-scoped `audit_logs` | Integration | **Partial** | `audit.controller.ts` (pagination/filter completeness) |

## 4. Resource Library (Priority 2.1 Foundation)
| Feature | Web Route | Web Status | API Endpoints | Persistence & Rules | Tests | Overall | Evidence |
|---|---|---|---|---|---|---|---|
| Resource Library List | `/resources` | `TanStackDataTable` + `DataBoundary`, search, dept/type/status filters, sort, pagination, bulk archive, restore | `GET /resources/:kind/paged`, `GET /resources/counts`, `POST /resources/:kind/:id/archive`, `/restore` | Tenant-scoped `resources` | Unit + MSW + Integration | **Complete** | `resources-library-view.tsx`, `resource.controller.ts` |
| Faculty (Create, Edit, Details, Archive, Restore) | `/resources/new`, `/resources/[kind]/[id]` | Create, inline Edit (`expectedV`), Details, Archive impact & Restore dialogs | `POST /resources/faculty`, `PATCH /resources/faculty/:id`, `GET .../usage` | Unique `facultyId`, `min <= max`, qualified subjects, CAS | Unit + MSW + Integration | **Complete** | `resource-detail-view.tsx`, `resource.service.ts` |
| Subjects (Create, Edit, Details, Duplicate, Archive, Restore) | `/resources/new`, `/resources/[kind]/[id]` | Create, inline Edit (`expectedV`), Duplicate, Details, Archive & Restore dialogs | `POST /resources/subject`, `PATCH /resources/subject/:id`, `POST .../duplicate` | `sessions * consecutive === periodsPerWeek`, CAS | Unit + MSW + Integration | **Complete** | `resource-detail-view.tsx`, `resource.service.ts` |
| Rooms & Labs (Create, Edit, Details, Fixed Room, Archive, Restore) | `/resources/new`, `/resources/[kind]/[id]` | Create, inline Edit (`expectedV`), Details, Archive & Restore dialogs | `POST /resources/room`, `PATCH /resources/room/:id` | Unique `building+number`, `faculty_room` forbidden, fixed classroom rules | Unit + MSW + Integration | **Complete** | `resource-detail-view.tsx`, `resource.rules.ts` |
| Availability Workspace | `/resources/availability` | Partial (`overrideMode` toggle is unconnected; missing search, day-off/copy-day bulk UI) | `PUT /resources/:kind/:id/availability`, `POST .../availability/bulk` | Structure non-working/break slots locked | Integration | **Partial** | `resources/availability/page.tsx` (lines 26, 32-77) |
| Resource Change Notices | `/resources/changes` | Real `DataBoundary` list with Keep / Update Snapshot actions | `GET /resources/changes`, `POST /resources/changes/:projectId/decide` | Tenant-scoped `projects` snapshot flags + audit | Unit + MSW | **Complete** | `resources/changes/page.tsx`, `resource-mongo.repository.ts` |
| CSV Import & Export | `/resources/import`, `/resources` | Clean empty upload state, 4-step import, export dialog with format & count preview | `POST /resources/import/stage`, `GET /resources/import/:importId`, `POST /resources/import/execute`, `POST /resources/export` | Staged `import_jobs` | Integration | **Partial** | `resources/import/page.tsx`, `import-export.service.ts` |

## 5. Projects, Templates, Blueprint & Canvas
| Feature | Web Route | Web Status | API Endpoints | Persistence & Rules | Tests | Overall | Evidence |
|---|---|---|---|---|---|---|---|
| Projects & New Project | `/projects`, `/projects/new` | Working | `GET/POST /projects`, `POST /projects/:id/snapshot` | Immutable snapshot, keep/apply defaults | Unit + Integration | **Partial** | `projects.controller.ts` |
| Templates | `/templates` | Working | `GET/POST /templates`, `POST /templates/:id/use` | Private / institution / public | Integration | **Partial** | `templates.controller.ts` |
| Guided Blueprint | `/projects/[id]/blueprint`, `/advanced` | Working | `GET /blueprints/:id`, `POST /blueprints/:id/ops`, `POST /auto-assign` | Op log write-through (`bp_ops`) | Unit + Integration | **Partial** | `blueprint.controller.ts` |
| Blueprint Canvas | `/projects/[id]/canvas` | Working | `GET /blueprints/:id/graph`, `POST /ops`, `PUT /layout` | React Flow + Redis cache | Unit | **Partial** | `canvas` feature + `blueprint.gateway.ts` |

## 6. Constraints, Validation, Generation, Editor, Publish
| Feature | Web Route | Web Status | API Endpoints | Persistence & Rules | Tests | Overall | Evidence |
|---|---|---|---|---|---|---|---|
| Constraints & Validation | `/projects/[id]/constraints`, `/validate`, `/validate/history`, `/final-validate` | Working | `GET/PUT /constraints`, `POST /validation/run`, `GET /latest`, `GET /history` | 12 hard + 8 soft rules | Unit + Integration | **Partial** | `packages/validation`, `validation.controller.ts` |
| Generation & History | `/projects/[id]/generate`, `/generate/[runId]`, `/options/[optionId]`, `/history` | Working | `POST /generation/start`, `POST /cancel`, `GET /runs/:id` | Worker BullMQ + Python OR-Tools | Unit + Integration | **Partial** | `generation.processor.ts`, `solver-http.adapter.ts` |
| Compare, Edit, Versions, Publish | `/compare`, `/edit`, `/versions`, `/public/[token]` | Working | `GET /timetables/draft`, `POST /ops`, `POST /save-version`, `POST /publish`, `GET /public/:token` | `tt_ops` + immutable published snapshot | Unit + Integration | **Partial** | `timetables.controller.ts`, `publishing.controller.ts` |

## 7. Role Homes, Notifications, Analytics & Super Admin
| Feature | Web Route | Web Status | API Endpoints | Persistence & Rules | Tests | Overall | Evidence |
|---|---|---|---|---|---|---|---|
| Designer Dashboard | `/dashboard` | Working | `GET /analytics/dashboard`, `GET /setup/wizard`, `GET /generation-runs/active` | Computed from Mongo | Unit + Integration | **Partial** | `dashboard-view.tsx` |
| Faculty, Student, Viewer Homes & Availability Requests | `/faculty`, `/availability`, `/student`, `/viewer` | Working | `GET /me/timetable`, `POST /availability-requests`, `POST /decide` | Role-scoped views | Integration | **Partial** | `availability-requests.controller.ts` |
| Notifications | `/notifications` | Working | `GET /notifications`, `POST /read` | In-app + Brevo/Nodemailer | Unit + Integration | **Partial** | `notifications` module |
| Analytics & Reports | `/analytics`, `/analytics/reports` | Working | `GET /analytics/insights`, `GET /analytics/reports`, `GET .../export` | Computed aggregations | Integration | **Partial** | `analytics.controller.ts` |
| Super Admin Console | `/admin`, `/admin/institutions`, `/admin/usage`, `/admin/audit`, `/admin/support` | Working | `GET /platform/*`, `POST /platform/institutions/:id/suspend|reactivate|deactivate` | `SUPER_ADMIN` only, support grant | Integration | **Partial** | `platform.controller.ts` |

## Dead Buttons, Missing Endpoints & Mismatches Summary
1. **`PATCH /resources/:kind/:id` missing**: Cannot edit Faculty, Subject, or Room after creation.
2. **`POST /resources/subject/:id/duplicate` missing**: No subject duplication endpoint.
3. **`GET /resources/:kind` unpaginated**: Returns flat array; lacks `page`, `limit`, `sortBy`, `sortDir`, `status`, `workloadBand`, and `{ items, total, page, limit }`.
4. **`/resources/changes` is a Stub**: Static JSX with toast-only buttons; needs real `GET /resources/changes` (or project snapshot diff list) and `POST /projects/:id/snapshot/update` wiring.
5. **`/resources/[kind]/[id]` is minimal**: Lacks edit form, archive impact dialog, restore dialog, weekly timetable grid, and compatible/eligible lookups.
6. **`/resources/import` has hardcoded sample CSV**: `useState('faculty_autumn2026.csv')` and sample row in runtime code; must start empty until user uploads a file.
7. **`/resources/availability` `overrideMode` toggle**: State exists in UI (`overrideMode`) without wiring or explanation.
