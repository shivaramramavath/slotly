# Slotly AI Chat Architecture

## Timeout Root Cause & Fix
Previously, `POST /ai/projects/:projectId/propose` ran an entire LLM planning call inside a single blocking HTTP request using the shared 15,000 ms axios timeout, causing `"timeout of 15000ms exceeded"` errors.

### Design Fix
1. **SSE Streaming (`POST /ai/projects/:projectId/stream`)**:
   - Uses `fetch` + `ReadableStream` (`text/event-stream`) with 5s server heartbeats and a client-side **idle timeout** (25s with no events) instead of a fixed 15s total-request limit.
   - Emits typed events: `started`, `step`, `token`, `proposal`, `heartbeat`, `error`, `done`.
2. **Intent Classification (`apps/api/src/modules/ai/domain/intent.ts`)**:
   - Greetings (`"hi"`, `"hello"`, `"thanks"`) return an immediate streamed welcome with live project counts — zero LLM wait.
   - Questions (`"what is missing?"`, `"explain ..."`) stream tokens directly via `ILlmProvider.streamChat`.
   - Action requests (`"add 2 sections"`, `"assign faculty"`) emit progress steps (`Reading the blueprint`, `Checking structure rules`, `Planning changes`, `Validating the plan`) followed by a validated `proposal` event.
3. **Cancellation & Typed Errors**:
   - `POST /ai/runs/:runId/cancel` aborts in-flight LLM streams and planner runs.
   - Typed error codes: `AI_TIMEOUT`, `AI_RATE_LIMITED`, `BUDGET_EXCEEDED`, `AI_UNAVAILABLE`, `VALIDATION_FAILED`, `FILE_REJECTED`.
4. **Attachments & Guardrails**:
   - `POST /ai/attachments/parse` validates extension/size, strips PII (emails, phone numbers), parses tabular rows for user review, and delimits all untrusted text inside `<untrusted_attachment>`.
   - Proposals are never auto-applied without dry-run validation and explicit Designer acceptance.
