# Login Issue Investigation (`docs/debug/LOGIN_ISSUE.md`)

## Symptom
Submitting valid credentials on `/login` (`http://localhost:3000/login`) displayed:
> `Unable to log in right now.`

## Reproduction & Evidence Captured
1. **Health check**:
   - `GET http://127.0.0.1:3000/login` -> `200 OK`
   - `GET http://127.0.0.1:3001/health` -> `Unable to connect to the remote server` (`ECONNREFUSED`)
2. **API Startup Logs (`tsx watch src/main.ts`)**:
   ```text
   [Nest] 28128  - ERROR [ExceptionHandler] Invalid API configuration:
     - mail.transport: Invalid enum value. Expected 'brevo' | 'smtp', received 'fake'
   ConfigValidationError: Invalid API configuration:
     - mail.transport: Invalid enum value. Expected 'brevo' | 'smtp', received 'fake'
       at parseAppConfig (packages/config/src/index.ts)
   ```
3. **Environment Inspection**:
   - `apps/api/.env` line 13 contained `EMAIL_PROVIDER=fake`.
   - `packages/config/src/schemas/mail.schema.ts` rejects `'fake'` (only `'brevo' | 'smtp'` are valid), causing `apps/api` to abort before binding port `3001`.
4. **Web Client Behaviour (`apps/web/src/app/(public)/login/page.tsx`)**:
   - `apiFetch('/auth/login', ...)` threw `TypeError: Failed to fetch` (Case 1: No response / network error because API was down).
   - `login/page.tsx` caught any non-`ApiClientError` (and also did not distinguish `RATE_LIMITED`, `EMAIL_NOT_VERIFIED`, `INTERNAL_ERROR`, or show `requestId` / retry) and rendered `"Unable to log in right now."`.

## Root Cause
1. **Primary**: `apps/api/.env` still had `EMAIL_PROVIDER=fake`, which failed `@slotly/config` validation on API startup, leaving port `3001` unreachable.
2. **Secondary (UX / Observability)**: `apps/web/src/app/(public)/login/page.tsx` did not surface specific messages for `RATE_LIMITED` (429), `EMAIL_NOT_VERIFIED`, `INTERNAL_ERROR` (with `requestId`), or a retry action when the API is unreachable.


## Additional Root Cause Found After Fixing `EMAIL_PROVIDER`
5. **Second Reproduction (`POST http://localhost:3001/auth/login` with `priya@aditya.edu`)**:
   - Status: `500 Internal Server Error`
   - Body: `{"code":"INTERNAL_ERROR","message":"Cannot read properties of undefined (reading 'enabled')","requestId":"req_01MAE3BRGMZ7B0W766BT35P9SF"}`
   - Cause: `scripts/seed-demo.mjs` inserted users without `twoFactor: { enabled: false }`, and `AuthPasswordService.login` / `AuthSessionService.getMe` / `AuthProfileService.enableTwoFactor` accessed `user.twoFactor.enabled` without optional chaining (`user.twoFactor?.enabled`).
   - Fix: Added optional chaining (`user.twoFactor?.enabled`, `user.twoFactor?.secret`) in all three auth services and added `twoFactor: { enabled: false }` to `scripts/seed-demo.mjs`.
