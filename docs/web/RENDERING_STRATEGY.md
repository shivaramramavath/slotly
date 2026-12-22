# Next.js Rendering Strategy (`@slotly/web`)

## Framework & PPR Note
- **Next.js Version**: `15.5.31` (stable).
- **Partial Prerendering (PPR)**: `cacheComponents` requires Next.js 16, and experimental PPR in Next.js 15 requires a canary release. On Next.js 15.5.31 stable, we use **React `<Suspense>` streaming** + **Server Components** + **per-request React Query SSR hydration** (`createServerQueryClient` + `HydrationBoundary`) with `cache: 'no-store'` on authenticated `serverApiFetch` calls so private tenant data is never shared across users.

## Architecture
- **Static Public Routes (`○`)**: `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, `/forbidden`, `/account-status`. Signed-in users visiting `/` are redirected to their role home (`/dashboard`, etc.) in `src/middleware.ts` (`decideRouteAccess`).
- **Dashboard Parallel Slots & Intercepting Modals**:
  - `src/app/(designer)/dashboard/layout.tsx` composes `@widgets`, `@sidebar`, and `@modal` slots (each with `loading.tsx`, `error.tsx`, `default.tsx`).
  - `src/app/(designer)/dashboard/@modal/(..)projects/new/page.tsx` intercepts `/projects/new` inside `<RouteModal>`, while direct refresh on `/projects/new` renders the full page.
- **Lazy-Loaded Heavy Client Bundles**:
  - `AnalyticsLazyView` (`next/dynamic`, `ssr: false`) defers Recharts on `/analytics`.
  - `CanvasLazyView` (`next/dynamic`, `ssr: false`) defers `@xyflow/react` on `/projects/[id]/canvas`.

## Route Rendering & Bundle Size Comparison (Before -> After)

| Route | Rendering Type | Before (Size / First Load) | After (Size / First Load) |
|---|---|---|---|
| `/` | Static (`○`) + Middleware redirect | 167 B / 106 kB | Static (`○`) |
| `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`, `/forbidden` | Static (`○`) | 166 B–4.72 kB / 108–171 kB | Static (`○`) |
| `/dashboard` | Dynamic (`ƒ`) SSR + Hydration + Parallel Slots | 10.7 kB / 191 kB | 11.1 kB / 195 kB (SSR hydrated + `@widgets`/`@sidebar`/`@modal`) |
| `/dashboard/(..)projects/new` | Dynamic (`ƒ`) Intercepting Modal | — | 886 B / 176 kB |
| `/projects` | Dynamic (`ƒ`) SSR + Suspense | 4.38 kB / 174 kB (CSR) | 4.49 kB / 188 kB (SSR) |
| `/analytics` | Dynamic (`ƒ`) + Lazy Client (`next/dynamic`) | 135 kB / 322 kB | **494 B / 114 kB** |
| `/projects/[id]/canvas` | Dynamic (`ƒ`) + Lazy Client (`next/dynamic`) | 89.6 kB / 283 kB | **427 B / 114 kB** |
