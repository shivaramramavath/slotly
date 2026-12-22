# Slotly Web — Current State (`apps/web`)

## 1. Current Dependencies & Versions
- Framework: `next` `^15.1.0` (15.5.31), `react` & `react-dom` `^19.0.0`, `typescript` `^5.7.2`
- Styling: `tailwindcss` `^3.4.16`, `clsx` `^2.1.1`, `tailwind-merge` `^2.5.5`, `lucide-react` `^0.468.0`
- Data & State: `@tanstack/react-query` `^5.62.7`, `zustand` `^5.0.2`, `socket.io-client` `^4.8.1`, `@xyflow/react` `^12.3.5`
- Testing: `vitest` `^2.1.8`

## 2. Hand-Made UI Primitives (`apps/web/src/components/ui/`)
- `avatar.tsx`, `breadcrumb.tsx`, `button.tsx`, `card.tsx`, `confirm-dialog.tsx`, `data-state-view.tsx`, `data-table.tsx`, `empty-state.tsx`, `form-field.tsx`, `page-header.tsx`, `progress-bar.tsx`, `role-chip.tsx`, `skeleton.tsx`, `status-chip.tsx`, `stepper.tsx`, `tabs.tsx`, `toast.tsx`, `top-nav.tsx`, `workflow-bar.tsx`.
- **Replaced / Upgraded**:
  - `toast.tsx` -> `sonner` + `shared/ui/sonner-toast.ts` (`notifySuccess`, `notifyError` with `requestId`)
  - `button.tsx` -> `cva` variants in `shared/ui/button.tsx` (preserving Slotly yellow primary + dark outlined secondary)
  - `data-table.tsx` -> `@tanstack/react-table` backed `shared/ui/data-table.tsx`
  - `lib/api-client.ts` -> `axios` instance in `shared/api/http-client.ts` with single-flight 401 refresh queue, CSRF header, idempotency key, safe GET retries, and `AbortSignal` support
  - Raw `new Date(...)` formatting -> `shared/lib/date.ts` (`date-fns` + `date-fns-tz`)
