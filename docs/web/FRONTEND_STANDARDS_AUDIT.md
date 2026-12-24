# Frontend Standards Audit (`apps/web/src`)

Audited `apps/web/src` (237 TS/TSX files) against the Frontend Engineering Standards & Architectural Guidelines.

## Baseline Checks
- `pnpm --filter @slotly/web typecheck`: **0 errors**
- `pnpm --filter @slotly/web lint`: **0 errors**
- `pnpm --filter @slotly/web test:unit`: **19/19 files, 71/71 tests passing**

## Findings

| Category | Status | Evidence & Details | Action |
|---|---|---|---|
| **Explicit `any` types** | Clean | 0 occurrences of `: any`, `as any`, or `<any>` in `apps/web/src` | Maintain |
| **Direct `apiClient` in UI** | Clean | 0 `apiClient.*` calls in `app/` or `components/` | Maintain |
| **Direct `fetch()` in `app/`** | 1 violation | `app/(public)/public/[token]/page.tsx:35` calls `fetch()` directly | Extract to `features/projects/api/public-timetable.api.ts` |
| **Feature `index.ts` barrels** | 10 missing | None of `ai-assistant`, `analytics`, `auth`, `blueprint`, `canvas`, `dashboard`, `institution`, `people`, `projects`, `resources` have `index.ts` | Add `index.ts` public APIs to all 10 features |
| **Raw `<select>` in JSX** | 6 violations | `institution-settings-view.tsx:258`, `wizard-step1-form.tsx:357`, `resource-detail-view.tsx:452,506`, `resources-library-view.tsx:396,520` | Replace with shadcn/ui `Select` |
| **Oversized files (> 200 lines)** | 38 files | Top offenders: `CanvasWorkspace.tsx` (1628), `RightInspector.tsx` (1024), `faculty-form.tsx` (964), `AiAssistantDrawer.tsx` (787), `setup-wizard-view.tsx` (755), `resource-detail-view.tsx` (739), `subject-qualifications-picker.tsx` (569), `institution-structure-view.tsx` (549), `resources-library-view.tsx` (545), `manage-people-view.tsx` (517) | Split incrementally into focused subcomponents + hooks |

## Remediation Slices (Completed)
1. **Slice 1**: Added `index.ts` public barrels to all 10 feature modules (`ai-assistant`, `analytics`, `auth`, `blueprint`, `canvas`, `dashboard`, `institution`, `people`, `projects`, `resources`).
2. **Slice 2**: Extracted `fetchPublicTimetable` from `app/(public)/public/[token]/page.tsx` into `features/projects/api/public-timetable.api.ts` and replaced all 6 raw `<select>` elements across `institution-settings-view.tsx`, `wizard-step1-form.tsx`, `resource-detail-view.tsx`, and `resources-library-view.tsx` with `Combobox`.
3. **Slice 3**: Split `RightInspector.tsx` (1024 lines) into `InspectorGeneralTab.tsx`, `InspectorResourcesTab.tsx`, `InspectorConstraintsTab.tsx`, and `InspectorChecksTab.tsx` under `features/canvas/components/inspector/`. Remaining large files (`CanvasWorkspace.tsx`, `faculty-form.tsx`, `AiAssistantDrawer.tsx`, etc.) are documented for follow-up decomposition.
