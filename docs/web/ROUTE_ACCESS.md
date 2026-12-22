# Slotly Web Route Access Map

All route protection in `apps/web` is governed by a single data table (`ROUTE_ACCESS_MAP`) and pure decision function (`decideRouteAccess`) in `apps/web/src/config/route-access.ts`, shared by:
- `apps/web/src/middleware.ts` (server-to-server `/auth/session-check` with `SESSION_CHECK_TIMEOUT_MS` and fail-closed redirect)
- `apps/web/src/shared/layout/require-role.ts` (server-side layout guard in each role group)
- `apps/web/src/config/route-access.test.ts` (verifies every `page.tsx` is classified)

> Framework security note: `apps/web` runs Next.js `15.5.31`, which includes the CVE-2025-29927 middleware authorization bypass patch, and enforces `requireRole()` independently in every role layout as defense in depth.

## Access Table

| Prefix | Category | Allowed Roles |
|---|---|---|
| `/invitations`, `/public`, `/account-status`, `/forbidden` | Public | Any |
| `/login`, `/signup`, `/forgot-password`, `/reset-password` | Guest-only | Redirects signed-in users to role home |
| `/verify-email` | Verify gate | Unverified signed-in users only |
| `/notifications`, `/switch-institution`, `/settings` | Shared signed-in | Any verified active user |
| `/dashboard`, `/setup`, `/projects`, `/resources`, `/templates`, `/analytics`, `/manage` | Role-gated | `DESIGNER` |
| `/faculty`, `/availability` | Role-gated | `FACULTY` |
| `/student` | Role-gated | `STUDENT` |
| `/viewer` | Role-gated | `VIEWER` |
| `/admin` | Role-gated | `SUPER_ADMIN` (platform-only) |
