# Setup Wizard Diagnostic Report (`SETUP_WIZARD.md`)

**Date:** 2026-12-22
**Scope:** `/setup` (`SetupWizardView`), `/setup/wizard*` (`TenancyController` / `TenancyService`), `packages/contracts/src/phase2.ts`, `verify-email` redirect, and shared UI primitives.

## Live Reproduction Evidence

- **Login (`POST http://localhost:3001/auth/login`)**: `200 OK`
  - Response: `{"needsInstitutionChoice":false,"needsVerification":false,"csrfToken":"c3AZcAXTEak-COjM0fc1wk9VMHjWkR6E"}`
- **Wizard Load (`GET http://localhost:3001/setup/wizard`)**: `200 OK`
  - Returned `institution` object: `{"_id":"01MAC1FBJM4YCZ34J9SFFH0962","name":"Aditya Institute","slug":"aditya-institute","status":"ACTIVE","timezone":"Asia/Kolkata","plan":"PRO","v":1,...}`
  - **Missing fields on seeded/legacy institution**: `shortCode`, `type`, `contactEmail`, `setupProgress` are all absent (`undefined`), causing `SetupWizardView` to set `shortCode` and `type` to `undefined` and fall back to default progress.
- **Invalid Step 1 Submit (`POST http://localhost:3001/setup/wizard/step-1`)**: `400 Bad Request`
  - Response: `{"code":"VALIDATION_FAILED","message":"Input validation failed","details":{"formErrors":[],"fieldErrors":{"name":["String must contain at least 2 character(s)"],"shortCode":["String must contain at least 2 character(s)"],"contactEmail":["Invalid email"]}},"requestId":"req_01MAE63PYXW2QY9VQ1CDY3XWD6"}`
  - **Frontend behavior**: `saveStep1()` has no `try/catch`, no loading state, no form validation, and no error toast or field error mapping; errors fail silently as unhandled promise rejections.

## Feature-by-Feature Findings

| # | Feature | Observed Behaviour | Classification | Root Cause | Fix |
|---|---|---|---|---|---|
| 1 | **Continue** | No `<form>` submit, no client validation, no loading state, unhandled promise rejection on 400/409/500. | Frontend wiring bug + Contract mismatch | `saveStep1()` directly calls `apiFetch` with raw `useState` and no error handling; `shortCode`/`type` can be `undefined` from API. | Use `react-hook-form` + `zodResolver(UpdateInstitutionProfileSchema)` with loading state, error summary, first-invalid focus, and API `fieldErrors` mapping. |
| 2 | **Save and finish later** | Navigates to `/dashboard` without saving anything. | Missing feature / Frontend wiring bug | `onClick={() => router.push('/dashboard')}` does not call any save endpoint. | Save partial draft to `PATCH /setup/wizard/draft` (with confirmation toast) before navigating to `/dashboard`. |
| 3 | **Leave setup** | Navigates directly to `/dashboard` with no unsaved-changes prompt or draft save. | Missing feature | `onClick={() => router.push('/dashboard')}` has no dirty check or save-and-leave dialog. | Add dirty-state tracking + `beforeunload` guard + confirm/save-and-leave flow. |
| 4 | **Autosave** | Claims `"Saved automatically"` in UI, but sends zero requests. | Missing feature | No debounced draft endpoint, no `PATCH /setup/wizard/draft`, no revision check, no offline queue. | Implement `PATCH /setup/wizard/draft` with optimistic revision (`expectedVersion`), debounced client autosave, backoff retry, offline queue, and honest status indicator (`Saving`, `Saved just now`, `Offline — queued`, `Could not save, retrying`). |
| 5 | **Institution type chips** | Plain buttons; `type` becomes `undefined` if missing on institution; no descriptions or radio semantics. | Frontend wiring bug + UX gap | `setType(res.institution.type)` lacks fallback; buttons lack `radiogroup` keyboard semantics and descriptions. | Build accessible `radiogroup` card selector with icon, description, arrow-key navigation, and fallback to `'College'` only when creating defaults. |
| 6 | **Step list on the left** | Always opens at step 1; completed steps not clickable; future steps not locked; status pills wrap to 2 lines. | Frontend wiring bug + UI bug | `useState(1)` ignores server `progress`; `Stepper` uses `<li>` without click/lock support; `StatusChip` lacks `whitespace-nowrap`. | Derive initial step from `progress`, make completed steps clickable, lock future steps with tooltip, equalize card heights, and fix `StatusChip` wrapping. |
| 7 | **Resume and refresh** | Refreshing mid-step resets to step 1 and loses unsaved edits. | Missing feature | No server-side draft persistence (`draft` payload) or resume step calculation. | Store `setupProgress.draft` and `setupProgress.currentStep` in MongoDB via `PATCH /setup/wizard/draft` and restore on `GET /setup/wizard`. |
| 8 | **Role and access** | `/verify-email` redirects to `/dashboard` instead of `/setup`; non-owner Designers are not distinguished from the institution owner. | Missing feature / Access gap | `verify-email` hardcodes `/dashboard`; `TenancyController` checks `@RequireRole('DESIGNER')` without checking `ownerUserId` for setup wizard. | Redirect to `/setup` when `setupProgress.completedAt === null`; enforce owner check on wizard endpoints (with clear error for non-owners). |
| 9 | **Duplicate and conflict cases** | Duplicate `shortCode` allowed; phone/website/shortCode format unvalidated; no revision conflict detection. | API bug + Contract mismatch | No unique check/index on `shortCode`; weak Zod rules in `UpdateInstitutionProfileSchema`; no `expectedVersion` check. | Enforce `shortCode` uniqueness (`GET /setup/wizard/check-short-code` + `409 SHORT_CODE_TAKEN`), strict format validation + phone normalization, and `409 REVISION_CONFLICT`. |
| 10 | **Mojibake / UTF-8 corruption** | `SETUP Â· STEP 1 OF 4` and similar sequences (`Â·`, `â†’`, `â€“`, `Ã—`, `â€”`) appear across multiple web files. | Encoding bug | Double-encoded UTF-8 literals committed in TSX files. | Fix all corrupted strings across `apps/web/src`, centralize shared symbols, and add a mojibake gate to `scripts/ci/check-gates.mjs`. |
| 11 | **Signup prefill** | `contactEmail` is empty on Step 1 even though the owner signed up with an email. | API bug | `AuthRegistrationService` and `GoogleOAuthService` omit `contactEmail` and `setupProgress` when creating the institution. | Populate `contactEmail: createdUser.email` and initial `setupProgress` on institution creation. |
