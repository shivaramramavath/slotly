# Session Restore & Persistent Login Audit

## Executive Summary
Returning users are prematurely sent to `/login` when their short-lived access token (`slotly_access`, 15 min) expires or when concurrent refresh requests race under strict rotation.

## Confirmed Root Causes (with Evidence)

### 1. Middleware & Server Role Guard Require `slotly_access` Instead of Checking `slotly_refresh`
- **Evidence**:
  - `apps/web/src/middleware.ts:53-61`: checks `request.cookies.get(env.cookieName)` (`slotly_access`). When the 15-minute access cookie has expired and been evicted by the browser, `hasCookie` is `false`, so `middleware` sets `session = null` and redirects to `/login` without checking `slotly_refresh` or calling `/auth/refresh`.
  - `apps/web/src/shared/layout/require-role.ts:12-18`: likewise checks `cookieStore.get(env.cookieName)` (`slotly_access`) and redirects to `/login` when absent.
- **Fix**: Treat presence of `slotly_refresh` when `slotly_access` is missing/expired as a restorable session: middleware calls `POST /auth/refresh`, forwards the rotated `Set-Cookie` headers onto both the browser response and the downstream Server Component request headers, and continues without redirecting to `/login`.

### 2. Refresh Rotation Has No Grace Window (Concurrent Refresh Races Revoke the Family)
- **Evidence**:
  - `apps/api/src/modules/auth/application/use-cases/auth-session/auth-session.service.ts:34-44`: if `session.revokedAt !== null`, `refreshSession()` immediately revokes the entire `familyId` and calls `this.revocation.revokeUserAccess(...)`.
  - `apps/api/src/modules/auth/domain/entities.ts:30-42`: `SessionEntity` has no `rotatedAt`, `absoluteExpiresAt`, or `rememberMe` fields.
- **Fix**: Add a configurable refresh grace window (`JWT_REFRESH_GRACE_SECONDS`, default `20`s). When a just-rotated token is re-presented within the grace window, return a valid session bundle (or re-issue for the active successor session in that family) instead of revoking the family. Outside the grace window, genuine reuse revokes the family and logs a security audit event.

### 3. No Absolute Max Session Cap (`90d`) or "Remember Me" Support
- **Evidence**:
  - `apps/api/src/modules/auth/application/use-cases/auth-token/auth-token.service.ts:69`: `expiresAt` is always `now + jwtRefreshTtlSeconds` with no `absoluteExpiresAt` cap and no `rememberMe` option.
- **Fix**: Store `absoluteExpiresAt` (default `90` days via `JWT_REFRESH_MAX_TTL_DAYS`), `idleExpiresAt` / `expiresAt` (sliding `30` days via `JWT_REFRESH_TTL_DAYS`), and `rememberMe` on `SessionEntity`. On refresh, slide `expiresAt` forward capped at `absoluteExpiresAt`.

### 4. `AuthController` Does Not Pass `this.config.auth` to `setAuthCookies` / `clearAuthCookies`
- **Evidence**:
  - `apps/api/src/modules/auth/presentation/http/controllers/auth.controller.ts:54,67,139,151`: calls `setAuthCookies(res, tokens, this.config.auth.cookieSecure)` without `this.config.auth`, causing `cookieName`, `cookieDomain`, `cookieSameSite`, `jwtAccessTtlSeconds`, and `jwtRefreshTtlSeconds` to fall back to hardcoded defaults.
- **Fix**: Pass `this.config.auth` to every `setAuthCookies` and `clearAuthCookies` call, and include `sessionExpiresAt` / `accessExpiresInSeconds` in `/me` and `/auth/refresh` responses.

### 5. Axios Client & `RoleGroupGuard` Log Out on Non-Session Errors (Network / 5xx) and Lack Multi-Tab / Proactive Refresh
- **Evidence**:
  - `apps/web/src/shared/api/http-client.ts:138-145`: any error in `POST /auth/refresh` (including `status === 0` network failure or `502/503/504`) redirects to `/login`.
  - `apps/web/src/shared/layout/role-guard.tsx:22-26`: redirects to `/login` on any `meQuery.isError` and renders children before bootstrap finishes.
- **Fix**:
  - Distinguish terminal auth errors (`401` / `SESSION_EXPIRED` / `SESSION_REVOKED` / `REFRESH_REUSE_DETECTED`) from transient network/5xx errors; never log out on network/5xx/403/404.
  - Add a `SessionProvider` with single-flight boot (`/me` -> `/auth/refresh` -> `/me`), proactive refresh timer before access expiry, `BroadcastChannel` multi-tab coordination (single tab refreshes, logout syncs across tabs), and a non-blocking reconnecting banner when offline/5xx.
