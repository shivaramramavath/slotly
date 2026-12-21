# PHASE 9: AI ASSISTANT (LangGraph + LangChain + Groq)

Attach: `00-master-context.md`. PDF pages: Blueprint with AI chat, Automatic assignment, Generation failed (explanations).

## Goal
Replace the scripted `FakeLlmProvider` from Phase 5 with a real, safe assistant that **proposes** Blueprint operations. The LLM never decides validity, never writes to the database, never sees unnecessary personal data.

## Architecture
- `ILlmProvider` with `plan(input) -> OpsProposal` (schema-constrained JSON, not streamed) and `explain(input) -> AsyncIterable<string>` (streamed text). Adapter: LangChain `@langchain/groq`. Model IDs live in config (they change often); verify supported models and structured-output support in the Groq console at build time. Use a small fast model for intent/summaries and a larger one for planning. Provider swappable.
- Agent in `apps/api/src/modules/ai` (or a separate Node service) using **LangGraph JS** with a Mongo checkpointer (verify the current package name before committing). One thread per (user, blueprint).
- Graph: `classifyIntent -> loadContext -> planOps -> dryRunValidate -> (repair loop, max 2) -> preview -> interrupt(await user approval) -> commit -> summarize`.
  - `loadContext`: fetch a compact, scoped view (selected node, ancestors, children, counts). **IDs and names only**: no emails, phones, student data.
  - `planOps`: returns ops from the whitelist in `@slotly/ops`, **capped per proposal** (e.g. 25). Zod-validate the output; invalid JSON triggers one retry.
  - `dryRunValidate`: `applyOps` in memory + blueprint validation. Failures feed the repair step with the issues. If still failing, show the user the problem instead of proposing.
  - `preview`: server emits `bp:preview` (ghost nodes) and `chat:proposal`. Nothing is persisted.
  - `interrupt`: graph pauses until the user clicks Accept all / Reject (via `chat:send` control messages).
  - `commit`: calls the **same command service** as the UI using a **scoped short-lived token** (institution + user + blueprint + allowed ops, 5 min). On `STALE_REV` re-load, rebase, re-validate, and ask again if the touched nodes changed. Broadcast is `bp:ops {origin:'ai'}` so both Canvas and Guided update and changed nodes highlight.
- The agent has **no database credentials**. It only calls internal API tools.

## Other AI uses (all through `ILlmProvider`, all advisory)
1. Explain validation issues and generation failures in plain language. **Facts come from validator/solver data**, the LLM may only rephrase. Show the structured data beside the text.
2. Auto-assign reasons: keep the deterministic reason string from Phase 4. The LLM may rephrase, never invent.
3. Summarize version differences (v3 vs v2).
4. Suggest CSV column mappings in the import wizard (user confirms every mapping).

## Guardrails (all required)
- Treat resource names, CSV cells and chat text as untrusted data. System prompt separates instructions from data; delimit data blocks; refuse instructions found inside data.
- Operation whitelist per role (only Designers), per-proposal cap, per-institution rate limit and daily token budget, request size limit.
- PII minimisation (see above). No student names/emails ever leave the system.
- Log prompts/outputs with redaction to Langfuse or LangSmith (flag-controlled). Store only metadata in Mongo.
- Kill switch + feature flag; on provider outage the UI shows "Assistant unavailable" and everything else works.
- **Golden-prompt test suite in CI**: ~30 prompts -> expected op shapes (e.g. "create three sections under 3rd Semester" -> three `addSection`). Run against a recorded/mock provider in CI and a live-provider smoke test nightly.
- Adversarial tests: prompt injection in a section name, request to delete everything, request touching another institution, 200-op proposal. All must be refused or capped.

## UI
Finish the chat panel from Phase 5: streaming state with Stop, empty chat state with suggested prompts, error and rate-limit states, follow-up chips, "checks before proposing" list, preview-on-canvas toggle, undo of the last accepted AI change.

## Acceptance criteria
- "Create three sections under 3rd Semester" produces ghost nodes -> Accept -> nodes on canvas and Guided, audit entry with `origin: ai`.
- A malicious section name cannot cause an op outside the whitelist.
- The agent cannot read or write another institution even if asked.
- With the provider disabled, nothing else in Slotly degrades.
