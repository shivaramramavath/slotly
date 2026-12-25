# `apps/web` Restructure Audit & Baselines

## 1. Baseline Measurements (Before Migration)
- **Unit tests (`pnpm --filter @slotly/web test:unit`)**: 19 test files passed, 71 tests passed.
- **Typecheck (`pnpm --filter @slotly/web typecheck`)**: 0 errors.
- **ESLint (`pnpm --filter @slotly/web lint`)**: 0 errors.
- **Production build (`pnpm --filter @slotly/web build`)**: 59 App Router routes built; `First Load JS shared by all = 104 kB`; Middleware `52.5 kB`.
  - Key route First Load JS: `/` `108 kB`, `/login` `170 kB`, `/dashboard` `332 kB`, `/resources` `218 kB`, `/resources/new` `234 kB`, `/projects/[id]/canvas` `115 kB` (lazy), `/projects/[id]/edit` `190 kB`, `/analytics` `115 kB` (lazy).

## 2. Component Classification (21 Mixed / 58 Pure UI)
Mixed components that currently contain API calls, React Query hooks, Zustand store access, routing, or `useForm`:
1. `components/auth/account-menu.tsx` (147 lines) — `api/fetch, router`
2. `features/analytics/components/analytics-insights-view.tsx` (341 lines) — `api/fetch, react-query`
3. `features/canvas/components/AiAssistantDrawer.tsx` (788 lines) — `store`
4. `features/canvas/components/CanvasHeader.tsx` (117 lines) — `store`
5. `features/canvas/components/CanvasWorkspace.tsx` (1629 lines) — `api/fetch, store, router`
6. `features/canvas/components/header/header.types.ts` (50 lines) — `store`
7. `features/canvas/components/header/HeaderSyncStatus.tsx` (63 lines) — `store`
8. `features/institution/components/institution-settings-view.tsx` (311 lines) — `api/fetch, router`
9. `features/institution/components/institution-structure-view.tsx` (550 lines) — `api/fetch`
10. `features/institution/components/setup-wizard-view.tsx` (756 lines) — `react-query, router`
11. `features/institution/components/wizard-step1-form.tsx` (450 lines) — `useForm`
12. `features/people/components/manage-people-view.tsx` (518 lines) — `api/fetch, react-query`
13. `features/projects/components/ProjectsListClient.tsx` (137 lines) — `api/fetch`
14. `features/resources/components/create-subject-dialog.tsx` (339 lines) — `useForm`
15. `features/resources/components/faculty-form.tsx` (965 lines) — `react-query, useForm`
16. `features/resources/components/new-resource-view.tsx` (90 lines) — `router`
17. `features/resources/components/resource-detail-view.tsx` (731 lines) — `react-query, router`
18. `features/resources/components/resources-library-view.tsx` (550 lines) — `react-query`
19. `features/resources/components/room-form.tsx` (312 lines) — `react-query, useForm`
20. `features/resources/components/subject-form.tsx` (402 lines) — `react-query, useForm`
21. `features/resources/components/subject-qualifications-picker.tsx` (570 lines) — `react-query`

## 3. Route Groups, Slots & Special Files Gaps (70 route directories)
- **Root (`app/`)**: has `layout.tsx`, `loading.tsx`, `page.tsx`; missing `error.tsx`, `global-error.tsx`, `not-found.tsx`.
- **Route groups missing `layout.tsx`**: `(onboarding)`, `(public)`, `(settings)`, `(shared)`.
- **Route groups missing `loading.tsx` / `error.tsx`**: `(public)` missing `loading.tsx`; `(shared)` missing `layout.tsx`, `loading.tsx`, `error.tsx`.
- **Route groups missing `not-found.tsx`**: `(admin)`, `(designer)`, `(faculty)`, `(student)`, `(viewer)`.
- **Parallel slots**: `(designer)/dashboard/@modal` has `default.tsx` only (missing `loading.tsx`, `error.tsx`). Dashboard widgets, project overview, generation run, analytics, versions, and admin overview need independent parallel slots.
- **Large client `page.tsx` files (> 60 lines)**: `(admin)/admin/*`, `(designer)/projects/[id]/{generate,validate,compare,edit,versions,final-validate,constraints,advanced}`, `(designer)/resources/{import,availability,changes}`, `(settings)/settings/*`, `(public)/*`.

## 4. Duplicate & Overlapping Modules
- **Dual UI folders**: `components/ui/` (19 files including `button.tsx`, `skeleton.tsx`, `card.tsx`, `tabs.tsx`, `toast.tsx`, `confirm-dialog.tsx`, `data-table.tsx`, `form-field.tsx`, `breadcrumb.tsx`, `avatar.tsx`) vs `shared/ui/` (12 files including `button.tsx`, `skeleton.tsx`, `combobox.tsx`, `tanstack-table.tsx`, `sonner-toast.ts`).
- **Dual lib/api**: `lib/{api-client.ts,cn.ts}` vs `shared/api/http-client.ts` + `shared/lib/date.ts`.
- **Top-level folders to relocate**: `stores/blueprint-store.ts` -> `features/blueprint/store/`; `components/providers.tsx` -> `shared/providers/`; `components/auth/*` -> `features/auth/components/`; delete `src/tree.txt`.

## 5. Forms & Non-shadcn Controls
- **Raw forms (11)**: `login`, `signup`, `signup/complete-google`, `forgot-password`, `reset-password`, `verify-email`, `invitations/[token]`, `settings/profile`, `settings/security`, `institution-settings-view`, `resource-detail-view`.
- **React Hook Form (5)**: `wizard-step1-form`, `create-subject-dialog`, `faculty-form`, `room-form`, `subject-form`.
- **Raw HTML elements outside `shared/ui` & `components/ui`**: `button` (153), `input` (120), `textarea` (4), `label` (23), `table` (5), `select` (0).
