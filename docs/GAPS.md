# Slotly Deliberate Gaps & Open Questions

This file tracks deliberate gaps, deferred items, and open questions across build phases.

## Phase 0: Foundation
- **Brevo email adapter**: `FakeEmailProvider` is wired in Phase 0; real Brevo HTTP adapter will be added in Phase 1.
- **OR-Tools solver implementation**: `services/solver` provides the FastAPI health skeleton and test harness in Phase 0; CP-SAT model and solver pipeline are built in Phase 6.
- **Socket.IO Redis adapter**: `SocketIoBroadcaster` skeleton is implemented in Phase 0; full room auth and Redis adapter wiring happens in Phase 5.
- **Web auth middleware**: Role-based route guard middleware in `apps/web` is a stub in Phase 0 and will be wired to session/membership verification in Phase 1.
- **OTel exporter**: OpenTelemetry SDK hooks are initialized in `apps/api` with console/no-op fallback until collector configuration in Phase 10.

## Phase 1: Auth, Accounts, Tenancy, Invitations & Brevo Email
- **Google OAuth verification**: "Continue with Google" buttons and `googleId` schema fields are wired; live Google ID token signature verification awaits `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` credentials.
- **Socket.IO kick disconnect**: `LiveRevocationService` publishes to Redis `slotly:kick` and invalidates `permVersion` + sessions immediately; Socket.IO gateway subscription to `slotly:kick` will be attached when the Socket.IO server is wired in Phase 5.
- **Playwright browser E2E**: Full HTTP+cookie+CSRF+Mongo+Redis integration tests cover all Phase 1 flows; headless Playwright browser E2E specs will be added alongside Phase 2 setup flows.

## Phase 2: Institution Setup, Structure, Settings & People
- **Wizard Step 3 resource counts & CSV import**: Step 3 deep-links to Resource Library (`/design#resources`) with placeholder counts until Phase 3 (`resources` module) is implemented; People CSV import will reuse Phase 3's generic 4-step CSV importer.
- **Wizard Step 4 & structure node lock**: `IFirstProjectCreator` and `IUsedNodeChecker` use stub/no-op adapters behind ports until Phase 4 (`projects` module) is implemented.
- **Student strength vs enrolled Student count**: Sections hold `strength` used by Blueprints while People lists enrolled Student accounts; they are intentionally not auto-synced (open question: whether to offer a manual "Sync strength from enrolled" action in Phase 3/4).
- **Backup export download URL**: `POST /institution/backup` enqueues the BullMQ `institution-export` job; object storage signed URL generation will be wired when `IObjectStorage` (MinIO) is added.

## Phase 3: Resource Library (Faculty, Subjects, Rooms & Labs)
- **Resource usage & project snapshot diff**: `IResourceUsageProvider` uses `NoopResourceUsageProvider` and `/resources/changes` snapshot update actions will be wired to live Project snapshots in Phase 4.
- **AI CSV column mapping**: Optional AI-assisted column mapping in the 4-step importer is deferred to Phase 9 behind `ILlmProvider`.
- **People CSV import reuse**: The generic 4-step CSV staging/execution engine is built in `ImportExportService`; wiring People CSV import into `/manage/people` can reuse it directly.

## Phase 4: Projects, Snapshots, Ops Engine, Validation & Guided Blueprint
- **Canvas mode & realtime**: The `Guided | Canvas` toggle in `/projects/[id]/blueprint` disables Canvas mode until Phase 5 (`Socket.IO` + React Flow).
- **Hot Blueprint cache**: Per Phase 4 spec, Blueprint state is persisted in MongoDB only; hot Redis working copy (caching P1) is deferred to Phase 5.
- **Generation trigger**: The `Generate timetables` button on `/projects/[id]/validate` is disabled until the OR-Tools solver pipeline is wired in Phase 6.
- **Snapshot chunking**: Index `project_snapshot_chunks` is created in migration `0005`; standard snapshots are stored inline in `project_snapshots` until >12MB chunking is needed.

## Phase 5: Realtime Blueprint, Canvas & Caching P1

- **LLM provider (`FakeLlmProvider`)**: `apps/api/src/modules/ai/domain/llm-provider.port.ts` currently binds a scripted `FakeLlmProvider` that proposes `CSE-C`, `CSE-D`, and `CSE-E` `addSection` ops for AI preview/accept/reject flows. The real LangChain + Groq adapter (`ILlmProvider`) is scheduled for Phase 9.
- **Two-browser Playwright E2E**: Multi-client realtime sync, gap resync, offline queue replay, `STALE_REV` rebase, and Canvas node/AI interactions are verified via Socket.IO integration tests (`phase5.gateway.integration.test.ts`) and Zustand store unit tests (`blueprint-store.test.ts`); full two-browser Playwright E2E coverage is deferred to the end-to-end hardening pass.

## Phase 6: Constraints, Validation, Solver & Generation

- **Playwright E2E for Generation UI**: The end-to-end Constraint -> Validation -> Generate -> Generating -> Complete/Failed flow is verified via [`phase6.integration.test.ts`](file:///E:/Projects/Active/slotly/apps/api/src/modules/generation/phase6.integration.test.ts), [`test_solver_contract.py`](file:///E:/Projects/Active/slotly/services/solver/tests/test_solver_contract.py), and the Next.js production build; full browser Playwright E2E coverage is deferred to Phase 10.
- **Compare screen**: The full side-by-side timetable grid comparison & interactive editor (`/projects/[id]/compare` and `/projects/[id]/edit`) are scheduled for Phase 7.

## Phase 7: Compare, Timetable Editor, Versions & Publish

- **Playwright two-editor & PDF print export**: Concurrent editor conflict resolution (`RedisLuaOccupancyIndex`), durable final validation, immutable version publishing, and role-scoped live reads are verified via [`phase7.integration.test.ts`](file:///E:/Projects/Active/slotly/apps/api/src/modules/publishing/phase7.integration.test.ts) and [`timetable-ops.test.ts`](file:///E:/Projects/Active/slotly/packages/ops/src/timetable-ops.test.ts). Excel export uses `exceljs`, while PDF/PNG print uses browser print (`window.print()`); full Playwright two-editor E2E and headless Playwright PDF worker export are deferred to Phase 10.

## Phase 8: Role Homes, Availability Requests, Analytics & Platform Console

- **Product-owner confirmation required — Faculty availability change requests**: In Phase 8, Faculty members cannot silently alter availability that published timetables depend on; instead, they submit an availability change request with an impact preview (`"affects N classes in published vM"`), which the Designer accepts or declines. Accepting updates the faculty resource and flags affected drafts while leaving published timetables untouched. Confirm with the product owner that this governance rule matches desired institution policy.
- **Route/role Playwright E2E**: Role-based route isolation and API authorization are verified in integration tests (`phase8.integration.test.ts` + `auth.integration.test.ts`) and Next.js production build; full browser Playwright route-matrix E2E is deferred to Phase 10.

## Phase 9: AI Assistant (LangGraph + LangChain + Groq)

- **Live Groq API smoke test**: `GroqLlmProvider` is wired via `@langchain/groq` when `AI_PROVIDER=groq` and `GROQ_API_KEY` is configured; CI runs the 30-prompt golden suite (`ai.unit.test.ts`) and LangGraph integration test (`phase9.integration.test.ts`) against `FakeLlmProvider` so no external API key is required in local/CI runs.
- **Langfuse / LangSmith external tracing**: Proposal metadata is persisted in `ai_proposals` and `ai_threads` in MongoDB; external Langfuse/LangSmith trace forwarding is deferred to Phase 10 observability configuration.

## Phase 10: Hardening, Security, Observability, Performance & Release

- **Playwright Browser E2E & axe-core CI**: Playwright is not installed in this workspace (`Command "playwright" not found`). Cross-tenant isolation, 5-role route/API authorization matrix, CSV formula sanitization, `/metrics`, and `/health` latency are verified in [`phase10-hardening.integration.test.ts`](file:///E:/Projects/Active/slotly/apps/api/src/shared/phase10-hardening.integration.test.ts) alongside all phase integration suites; full browser Playwright E2E and automated axe-core accessibility scans remain deferred until Playwright is added to CI.
- **k6 Load Test**: External k6 load-generator execution against deployed staging infrastructure is deferred until staging deployment; solver 150-section scaling and API `/health` p95 latency are documented in [`PERF.md`](file:///E:/Projects/Active/slotly/docs/PERF.md).
- **Terraform Apply**: [`infra/terraform/main.tf`](file:///E:/Projects/Active/slotly/infra/terraform/main.tf) defines the AWS ECS/S3/Secrets Manager/CloudWatch topology across `dev`/`stage`/`prod`; `terraform plan`/`apply` is not run locally because no AWS credentials are configured in the workspace.
