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

## Remediation Slices
1. **Slice 1**: Add `index.ts` public barrels to all 10 feature modules.
2. **Slice 2**: Extract `fetch()` out of `app/(public)/public/[token]/page.tsx` and replace all 6 raw `<select>` elements with shadcn/ui `Select`.
3. **Slice 3**: Decompose the largest monolithic components (`faculty-form.tsx`, `RightInspector.tsx`, `CanvasWorkspace.tsx`) into focused subcomponents and hooks while keeping tests green.
