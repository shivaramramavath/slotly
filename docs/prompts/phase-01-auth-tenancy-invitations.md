# PHASE 1: AUTH, ACCOUNTS, TENANCY, INVITATIONS, BREVO EMAIL

Attach: `00-master-context.md`. PDF pages: Access model, Log in, Sign up, Forgot password, Verify email, Invitation (valid), Invitation states, Reset password, Account status, Account menu, Switch institution, Profile, Security, Notifications settings.

## Goal
Secure accounts and multi-institution memberships with the exact roles and screens in the PDF, plus transactional email through Brevo.

## Backend

### Data
Collections: `users` (email unique, passwordHash argon2id, googleId?, emailVerifiedAt, twoFactor?, locale, timezone), `institutions` (name, shortCode, type, ownerUserId, status: active/suspended/deactivated, timezone), `memberships` (userId, institutionId, role: designer/faculty/student/viewer, status: invited/active/suspended/inactive, scope for viewers/students, facultyProfileId?, studentSectionId?), `invitations`, `sessions`, `email_log`, `suppression_list`, `audit_log`, `outbox`.
Super Admin is a `platformRole` on the user, not a membership.

### Flows
1. **Sign-up** (email+password or Google OAuth): fields full name, institution name, work email, password, terms. Never accepts a role. In one transaction: create user (unverified), institution, membership role=designer, owner. Send verification email via outbox.
2. **Verify email**: one-time token (store **hash only**, single use, 24h expiry). Resend with 60s cooldown (matches the "Resend in 0:42" UI). Unverified users see the "Verify your email" status screen and cannot reach protected areas.
3. **Login**: email+password or Google; optional TOTP 2-step. Rate limit per IP + per account. Generic error text (no account enumeration). On success choose institution: last used, or the switcher if several.
4. **Forgot / reset password**: hashed single-use token, 1h expiry, rules checklist (8+ chars, number, match). Reset revokes all sessions.
5. **Sessions**: httpOnly + Secure + SameSite=Lax cookies, short access token + rotating refresh token (reuse detection revokes the family). CSRF token for cookie-auth mutations. Active-sessions list with per-device sign-out and "Sign out all other devices".
6. **Invitations**: created in Phase 2 by the People module, but build the entity, token (hashed), 7-day expiry, and the **accept** endpoint now. Statuses: valid, expired, revoked, accepted, invalid, email-mismatch. Accept sets name and password (or Google), activates the membership, marks the invitation accepted, lands on the role home. The role is read-only on the accept screen.
7. **Account status**: suspended (institution or user), deactivated, not verified. Each returns a typed error that the web maps to the matching status screen. Suspended institutions block everyone in it.
8. **Multi-institution**: `GET /me` returns memberships with role + status per institution. Switch institution: `POST /session/switch` re-issues the token with that institution and role. Data is never mixed. Invited memberships show an Accept action; suspended ones are listed but unavailable.
9. **Authorization**: CASL ability factory built from (role, institution, scope). Guards on every route; decorators `@RequireRole()`. Super Admin has **no** ability on timetable, resource or people content (assert in tests).
10. **Live access revocation**: on suspend / role change / membership removal publish a Redis "kick" so Socket.IO disconnects that user's sockets and refresh tokens are revoked. A cached permission must never outlive a change (use a per-user `permVersion` checked per request).
11. **Profile, Security, Notification preferences** endpoints (password change, Google link/unlink, 2FA enable/disable, sessions, per-event in-app/email toggles, frequency instant/daily/weekly).

### Brevo email (via `IEmailProvider`)
- `BrevoEmailAdapter`: POST to Brevo transactional API with template IDs. Map `EmailTemplateKey -> templateId` in config with a typed params schema per template: verifyEmail, invitation, invitationReminder, resetPassword, generationFinished, generationFailed, accountSuspended, passwordChanged.
- Outbox pattern: use case saves its data + outbox event in one transaction. Worker creates `email_log` (queued), sends with retry/backoff and an idempotency key, stores `providerMessageId`.
- `/webhooks/brevo` secured with a bearer token: delivered, soft/hard bounce, blocked, invalid, spam, unsubscribed. Put our `emailLogId` in the custom header and tags to match events. Store UTC `ts_event` only.
- Effects: hard bounce or block marks the invitation "delivery failed" (People shows "fix email, then resend"); hard bounce/unsubscribe adds to `suppression_list` and Slotly never emails it again.
- Dev: FakeEmailProvider + Mailpit preview page.

### Cron (BullMQ job schedulers)
Hourly: expire invitations, send reminders. Nightly: check stuck `queued` emails. Each runs once across nodes.

## Frontend screens (match the PDF exactly)
Login, Sign up, Forgot password, Verify email, Reset password, Accept invitation (valid), Invitation states (six cards), Account status (three), Account menu (name, email, institution with Designer/Owner chips, Personal vs Institution groups), Switch institution list, Profile, Security, Notifications settings (event table with in-app/email toggles). Role-aware route guard in middleware: unauthenticated to login, unverified to verify, suspended to status screen.

## Acceptance criteria
- Sign-up creates user + institution + owner Designer atomically, and no payload can set a role.
- Every invitation state renders the correct screen and only "valid" shows the form.
- Suspending a user disconnects live sockets and invalidates tokens within seconds.
- A Faculty user from institution A gets 403/404 on institution B resources (test).
- Brevo webhook flips delivery state; a hard bounce is never re-sent.
- Tokens are stored hashed; reuse of a refresh token revokes the session family.

## Tests
Unit (abilities, token lifecycle), integration (auth flows with Mongo+Redis), e2e (sign-up to verify to dashboard stub; invite accept), security tests (enumeration, brute force, CSRF, wrong tenant).

## Do NOT
Build People management UI (Phase 2) or any role home beyond a placeholder.
