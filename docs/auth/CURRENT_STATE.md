# Slotly Auth & Authorization — Current State Audit

## 1. What Already Works
- **Backend (`apps/api/src/modules/auth/`)**:
  - **Credentials & Registration** (`auth-registration.service.ts`, `auth-password.service.ts`):
    - Argon2id password hashing via `argon2` in `domain/tokens.ts`.
    - Transactional sign-up (`uow.runInTransaction`) creating an `UNVERIFIED` user, institution, owner `DESIGNER` membership, outbox `email.send` verification event (24 h hashed token), and `AUTH_SIGNUP` audit record.
    - Email verification (`verifyEmail`), resend verification with 60 s cooldown, and `changePendingEmail`.
    - Forgot/reset password (1 h hashed single-use token, identical response regardless of email existence, revokes all sessions on reset, queues password-changed email).
    - Change password (`changePassword`) and TOTP 2FA (`setupTwoFactor`, `confirmTwoFactor`, `disableTwoFactor`) using `otplib`.
    - Per-IP and per-account rate limiting via Redis (`rate-limiter.adapter.ts`).
  - **Sessions, Cookies & Revocation** (`auth-session.service.ts`, `auth-token.service.ts`, `auth-cookie.helper.ts`, `revocation.service.ts`):
    - Short-lived JWT access token (`slotly_access`, `httpOnly`, `SameSite=Lax`) + rotating refresh token (`slotly_refresh`, `httpOnly`, stored hashed in `sessions` with UA, IP, `familyId`, `replacedBySessionId`).
    - Refresh token reuse detection: presenting a revoked refresh token revokes the entire `familyId` and triggers `revocation.revokeUserAccess`.
    - CSRF double-submit token (`slotly_csrf` + `x-csrf-token`) enforced in `CsrfGuard` for cookie-authenticated mutations.
    - `permVersion` (`permv:<userId>` in Redis/L1 cache) checked in `AuthGuard` on every request; `POST /session/switch` re-issues tokens for another active membership.
  - **Authorization (`permissions.catalog.ts`, `ability.factory.ts`, `roles.guard.ts`)**:
    - Single-source `PERMISSIONS_CATALOG` consumed by CASL `AbilityFactory` and `roles-matrix.ts`.
    - All 5 roles (`SUPER_ADMIN`, `DESIGNER`, `FACULTY`, `STUDENT`, `VIEWER`), with explicit inverted `cannot` rules on `SUPER_ADMIN` for institution timetable/resource/people content.
    - Architecture test (`architecture.unit.test.ts`) enforces `@RequireRole` / `@Roles` / `@Public` / `@UseGuards` on all controllers.
- **Frontend (`apps/web/src/`)**:
  - `middleware.ts` protects non-public routes by checking `slotly_access` cookie.
  - Public auth pages exist under `app/(public)/`: `login`, `signup`, `forgot-password`, `reset-password`, `verify-email`, `invitations/[token]`, `account-status`, `public/[token]`, plus `switch-institution` and `settings/security`.
  - `lib/api-client.ts` sends `credentials: 'include'`, `x-csrf-token`, and retries once after `/auth/refresh` on 401.

## 2. What Is Missing
1. **Google OAuth (Server-side Authorization Code + PKCE)**:
   - No `IIdentityProvider` port or `GoogleIdentityAdapter` (ID token verification, JWKS/iss/aud/exp/nonce/`email_verified`).
   - No `identities` collection/migration or `IIdentityRepository` (`(provider, subject)` and `(userId, provider)` unique indexes).
   - No `GET /auth/google/start`, `GET /auth/google/callback`, `POST /auth/google/signup-complete`, `POST /auth/google/link`, or `DELETE /auth/google`.
   - No Google buttons, error-code banner on `/login`, `/signup/complete-google` "Name your institution" flow, Google accept-invite flow, or Security page link/unlink UI.
2. **Config & Cookie Consistency**:
   - `packages/config/src/schemas/auth.schema.ts` is missing `OAUTH_STATE_TTL_SECONDS`, `FEATURE_GOOGLE_OAUTH`, and `GOOGLE_REDIRECT_URI` alias.
   - `auth-cookie.helper.ts` hardcodes `'slotly_access'` and `15 * 60 * 1000` instead of reading `config.auth.cookieName`, `cookieDomain`, `cookieSameSite`, `jwtAccessTtlSeconds`, `jwtRefreshTtlSeconds`.
3. **Credential & Policy Hardening**:
   - Common-password rejection and audit logging of failed login attempts (`AUTH_LOGIN_FAILED`) should be enforced explicitly.
   - `SignUpRequestSchema` should be `.strict()` (or verified to reject any `role` field).
4. **Auth Documentation**:
   - `docs/auth/GOOGLE_SETUP.md` and `docs/auth/FLOWS.md` do not exist yet.

## 3. Contradictions / Divergences Found
- **None structural**: `AuthGuard`, `CsrfGuard`, `AbilityFactory`, `PERMISSIONS_CATALOG`, and `tenancy` already align with the 5-role, cookie-only, no-role-on-signup, 7-day-invitation model. We will extend and harden them without rewriting working flows.
