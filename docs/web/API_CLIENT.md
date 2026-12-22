# Slotly Web API Client (`shared/api/http-client.ts`)

All browser HTTP calls go through the single configured Axios instance (`httpClient`) exported from `apps/web/src/shared/api/http-client.ts` (re-exported by `@/lib/api-client` for compatibility).

## Behaviours
1. **Base URL & Credentials**: Reads `clientEnv.apiUrl`, sets `withCredentials: true`, `timeout: 15000`, `Content-Type: application/json`.
2. **Request Interceptor**:
   - Attaches `X-Request-Id` for tracing.
   - On `POST`, `PUT`, `PATCH`, `DELETE`: attaches `Idempotency-Key` (generated once per call and preserved across retries) and `X-CSRF-Token` from `slotly_csrf`.
3. **Response Interceptor**:
   - Maps API `ErrorResponse` JSON (`{ code, message, details, requestId }`) into `ApiClientError`.
   - **Single-flight 401 refresh**: Concurrent `401` responses share one `POST /auth/refresh` promise and retry once; on refresh failure, redirects to `/login?next=<current>`.
   - **Safe GET retries**: Retries `GET` on network error or `502`/`503`/`504` up to 2 times with backoff, respecting `AbortSignal`.

## Adding a Feature API Call
1. Add typed functions in `apps/web/src/features/<feature>/api/<feature>.api.ts` calling `apiFetch<T>(...)`.
2. Define query keys and TanStack Query hooks in `apps/web/src/features/<feature>/hooks/use-<feature>.ts`.
3. Never call `fetch()` or `axios` directly inside UI components.
