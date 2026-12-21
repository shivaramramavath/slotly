# Slotly Codebase Refactor Audit (`R1`)

Generated from read-only scans of `apps/`, `packages/`, and `services/`. Every finding maps to a recommended action and target refactor prompt (`R1`–`R5`).

---

## 1. Environment Variable Access (`process.env` / `os.environ` / `import.meta.env`)

`services/solver` had zero `os.environ` / `process.env` matches. All non-test `process.env` reads in TypeScript are listed below:

| File | Line | Variable(s) | Recommended Action | Target |
|---|---|---|---|---|
| `apps/api/src/core.module.ts` | 45, 53, 54, 125, 128, 134–139 | `LOG_LEVEL`, `RATE_LIMIT_TTL_MS`, `RATE_LIMIT_MAX`, `SOLVER_PROVIDER`, `SOLVER_URL`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | Replace with `AppConfigService` typed getters & dynamic module factories | R1 |
| `apps/api/src/modules/generation/application/generation.service.ts` | 173 | `REDIS_URL` | Inject `AppConfigService.redis.url` instead of reading `process.env` | R1 |
| `apps/api/src/shared/presentation/health.controller.ts` | 84 | `NODE_ENV` | Inject `AppConfigService.app.nodeEnv` (and remove fake email dev endpoint or gate via config) | R1 |
| `apps/worker/src/main.ts` | 282 | `SOLVER_URL` | Use shared `@slotly/config` worker config | R1 |
| `packages/config/src/index.ts` | 12 | `process.env` | Keep as central config loader entry point (allowed by ESLint override) | R1 |
| `apps/web/src/app/admin/audit/page.tsx` | 22 | `NEXT_PUBLIC_API_URL` | Import `clientEnv.apiUrl` from `apps/web/src/config/env.ts` | R1 |
| `apps/web/src/app/analytics/reports/page.tsx` | 18 | `NEXT_PUBLIC_API_URL` | Import `clientEnv.apiUrl` from `apps/web/src/config/env.ts` | R1 |
| `apps/web/src/app/faculty/page.tsx` | 39 | `NEXT_PUBLIC_API_URL` | Import `clientEnv.apiUrl` from `apps/web/src/config/env.ts` | R1 |
| `apps/web/src/app/manage/audit/page.tsx` | 37 | `NEXT_PUBLIC_API_URL` | Import `clientEnv.apiUrl` from `apps/web/src/config/env.ts` | R1 |
| `apps/web/src/app/notifications/page.tsx` | 50 | `NEXT_PUBLIC_API_URL` | Import `clientEnv.apiUrl` from `apps/web/src/config/env.ts` | R1 |
| `apps/web/src/app/projects/[id]/edit/page.tsx` | 78 | `NEXT_PUBLIC_API_URL` | Import `clientEnv.apiUrl` from `apps/web/src/config/env.ts` | R1 |
| `apps/web/src/app/projects/[id]/generate/[runId]/page.tsx` | 80 | `NEXT_PUBLIC_API_URL` | Import `clientEnv.apiUrl` from `apps/web/src/config/env.ts` | R1 |
| `apps/web/src/app/projects/[id]/versions/page.tsx` | 93 | `NEXT_PUBLIC_API_URL` | Import `clientEnv.apiUrl` from `apps/web/src/config/env.ts` | R1 |
| `apps/web/src/app/public/[token]/page.tsx` | 33 | `NEXT_PUBLIC_API_URL` | Import `clientEnv.apiUrl` from `apps/web/src/config/env.ts` | R1 |
| `apps/web/src/app/student/page.tsx` | 41 | `NEXT_PUBLIC_API_URL` | Import `clientEnv.apiUrl` from `apps/web/src/config/env.ts` | R1 |
| `apps/web/src/app/viewer/page.tsx` | 42, 51 | `NEXT_PUBLIC_API_URL` | Import `clientEnv.apiUrl` from `apps/web/src/config/env.ts` | R1 |
| `apps/web/src/lib/api-client.ts` | 24 | `NEXT_PUBLIC_API_URL` | Import `clientEnv.apiUrl` from `apps/web/src/config/env.ts` | R1 |
| `apps/web/src/stores/blueprint-store.ts` | 91 | `NEXT_PUBLIC_WS_URL` | Import `clientEnv.wsUrl` from `apps/web/src/config/env.ts` | R1 |
| `apps/api/src/**/*.test.ts` (9 test files) | various | `MONGO_URI`, `REDIS_URL`, `JWT_*`, `SOLVER_PROVIDER`, `AI_PROVIDER` | Allowed in `test/**` / `*.test.ts` via test helpers | R1–R2 |

---

## 2. Hard-Coded Domain Data & Placeholders

| File | Line(s) | Sample / Pattern Found | Kind | Recommended Action | Target |
|---|---|---|---|---|---|
| `apps/api/src/modules/ai/domain/llm-provider.port.ts` | 159, 207–212, 265–266 | `FakeLlmProvider` (`CSE-Honors`, `CSE-A`, `CSE-B`) | Mock / Fake in runtime file | Move `FakeLlmProvider` to `apps/api/test/support/` | R1 |
| `apps/web/src/app/page.tsx` | 10 | `<TopNav role="DESIGNER" userName="Dr. Rao" institutionName="Aditya Institute" />` | Mock data in runtime UI | Load session/institution dynamically or render unauthenticated landing | R4 |
| `apps/web/src/components/ui/top-nav.tsx` | 114–115 | `userName = 'Dr. Rao'`, `institutionName = 'Aditya Institute'` | Mock default props | Remove demo defaults; require props or use neutral `""` fallback | R4 |
| `apps/web/src/components/auth/account-menu.tsx` | 15–20 | `'Priya R.'`, `'priya@aditya.edu'`, `'Aditya Institute'` | Mock fallback in component | Replace with loading/empty state until `/auth/me` resolves | R4 |
| `apps/web/src/components/auth/role-home-placeholder.tsx` | 12, 51 | `RoleHomePlaceholder` placeholder component | Placeholder code | Remove once all role homes render real API data | R4 |
| `apps/web/src/app/design/page.tsx` | — | Dev-only showcase / placeholder page | Dev-only page | Gate or remove from production route tree | R4 |
| `apps/web/src/app/setup/page.tsx` | 60 | `useState('Aditya Institute')` | Mock initial form state | Default to `''` with neutral placeholder | R4 |
| `apps/web/src/app/resources/new/page.tsx` | 24, 151, 222, 232, 315, 325 | `useState('FAC-0112')`, placeholders (`Dr. Anand Rao`, `Room 101`, `Java Lab`) | Mock initial state & placeholders | Default `facultyId` to `''`; keep neutral format hints | R4 |
| `apps/web/src/app/resources/import/page.tsx` | 42 | `'FAC-0112,Dr. Anand Rao,rao@aditya.edu...'` | Sample CSV hint | Move to neutral generic CSV format template | R4 |
| `apps/web/src/components/ui/toast.tsx` | 39 | `Math.random().toString(36)` | UI ID generation | Acceptable ephemeral UI key (or use `crypto.randomUUID()`) | R4 |
| `apps/web/src/stores/blueprint-store.ts` | 159 | `Math.random().toString(36)` | Client `opId` generation | Use `crypto.randomUUID()` / ULID helper | R4 |
| `apps/api/src/**/*.test.ts`, `packages/**/*.test.ts` | various | `Aditya Institute`, `Priya R.`, `Dr. Anand Rao`, `CSE-A` | Test-only fixtures | Keep in test files & `scripts/seed/` | — |

---

## 3. Fakes & In-Memory Adapters in Production Paths

| Class | Definition File | Production Importers | Recommended Action | Target |
|---|---|---|---|---|
| `FakeLlmProvider` | `apps/api/src/modules/ai/domain/llm-provider.port.ts:122` | `ai.module.ts:6,27`, `blueprint.module.ts:7,27` | Move to `apps/api/test/support/`; use config factory in `ai.module.ts` & `blueprint.module.ts` | R1 |
| `FakeEmailProvider` | `apps/api/src/shared/infrastructure/adapters/email-fake.adapter.ts:14` | `core.module.ts:9,119`, `health.controller.ts:5,17,88` | Move to `apps/api/test/support/`; bind `BrevoEmailAdapter` / `MailpitSmtpAdapter` in `EmailModule` | R1 |
| `FakeSolverAdapter` | `apps/api/src/shared/infrastructure/adapters/solver-fake.adapter.ts:4` | `core.module.ts:18,126` | Move to `apps/api/test/support/`; `SolverModule` binds `HttpSolverAdapter` only | R1 |
| `InMemoryObjectStorageAdapter` | `apps/api/src/shared/infrastructure/adapters/object-storage-inmemory.adapter.ts:3` | `core.module.ts:19,142` | Move to `apps/api/test/support/`; `StorageModule` binds `S3ObjectStorageAdapter` | R1 |
| `InMemoryCache` | `apps/api/src/shared/infrastructure/adapters/cache-inmemory.adapter.ts:10` | Exported from `shared/infrastructure/adapters` | Move to `apps/api/test/support/` | R1 |
| `FakeClock` | `apps/api/src/shared/infrastructure/adapters/clock.adapter.ts:13` | Co-located with `SystemClock` | Move `FakeClock` to `apps/api/test/support/` | R1 |
| `FakeIdGenerator` | `apps/api/src/shared/infrastructure/adapters/id-generator.adapter.ts:10` | Co-located with `UlidIdGenerator` | Move `FakeIdGenerator` to `apps/api/test/support/` | R1 |
| `InMemoryAuditLog` | `apps/api/src/shared/infrastructure/adapters/audit-log.adapter.ts:8` | Co-located with `MongoAuditLog` | Move `InMemoryAuditLog` to `apps/api/test/support/` | R1 |
| `InMemoryOutbox` | `apps/api/src/shared/infrastructure/adapters/outbox.adapter.ts:8` | Co-located with `MongoOutbox` | Move `InMemoryOutbox` to `apps/api/test/support/` | R1 |
| `FakeUnitOfWork` | `apps/api/src/shared/infrastructure/adapters/unit-of-work.adapter.ts:6` | Co-located with `MongoUnitOfWork` | Move `FakeUnitOfWork` to `apps/api/test/support/` | R1 |
| `InMemoryTenantRepository` | `apps/api/src/shared/infrastructure/persistence/base.repository.ts:127` | Co-located in `base.repository.ts` | Move `InMemoryTenantRepository` to `apps/api/test/support/` | R1 |
| `StubFirstProjectCreator` | `apps/api/src/modules/tenancy/domain/ports.ts:15` | Co-located in `tenancy/domain/ports.ts` | Move `StubFirstProjectCreator` to `apps/api/test/support/` | R1 |

---

## 4. Dead or Empty Code

| Path | Finding | Recommended Action | Target |
|---|---|---|---|
| `apps/api/src/modules/audit/application` | Empty directory | Populate with audit query/command handlers or remove | R2 |
| `apps/api/src/modules/audit/domain` | Empty directory | Populate with audit port/types or remove | R2 |
| `apps/api/src/modules/audit/infrastructure` | Empty directory | Populate with audit repository or remove | R2 |
| `apps/api/src/tree.txt` (if present) | Scratch tree snapshot | Remove committed scratch file if present | R2 |

---

## 5. Architecture Violations, Oversized Files (>250 lines) & Service Coupling

- **Boundary Lint (`pnpm lint:boundaries`)**: `depcruise --config .dependency-cruiser.cjs apps packages` passed with **0 violations** across 1,090 modules / 4,065 dependencies.
- **Files over 250 lines (non-test)**:
  - API: `auth.service.ts` (817), `timetable.service.ts` (508), `publishing.service.ts` (400), `resource.service.ts` (367), `generation-pipeline.ts` (357), `generation.service.ts` (334), `import-export.service.ts` (330), `auth.controller.ts` (312), `blueprint.gateway.ts` (309), `projects.service.ts` (306), `blueprint.service.ts` (285), `platform-mongo.repository.ts` (285), `resource-mongo.repository.ts` (277), `tenancy.service.ts` (270), `constraints/domain/entities.ts` (267), `llm-provider.port.ts` (258), `base.repository.ts` (251) -> Split into single-purpose Command/Query handlers & Repositories in **R2/R3**.
  - Worker: `apps/worker/src/main.ts` (410) -> Split into dedicated processors/schedulers in **R5**.
  - Packages: `packages/validation/src/candidate-rules.ts` (404), `packages/ops/src/reducer.ts` (376), `packages/validation/src/blueprint-rules.ts` (254) -> Apply Strategy + Registry / Specification in **R3**.
  - Web: `setup/page.tsx` (466), `setup/structure/page.tsx` (433), `manage/people/page.tsx` (413), `resources/new/page.tsx` (402), `settings/institution/page.tsx` (287), `resources/page.tsx` (265), `resources/import/page.tsx` (256) -> Extract feature components, hooks, and API services in **R4**.

---

## 6. Missing Migrations / Indexes & Controller Auth Surface

- **Existing migrations**: `0001_initial_indexes.ts` through `0006_phase6_constraints_validation_generation_indexes.ts` in `apps/api/src/shared/infrastructure/persistence/migrations/`.
- **Missing migrations (`0007`+)**: Timetables (`tt_ops`, `timetable_snapshots`, `timetable_locks`), Publishing (`timetable_versions`, `public_share_links`), Notifications (`notifications`, `notification_preferences`), Platform (`support_tickets`, `institution_usage`), Analytics (`analytics_events`), AI (`ai_threads`, `ai_proposals`), Outbox (`outbox_emails`, `email_suppressions`), Sessions TTL (`sessions`), and Idempotency (`idempotency_keys`) -> Add in **R1 Step 4**.
- **Controllers**: Global `JwtAuthGuard` + `RolesGuard` protect routes by default; `@Public()` is explicitly applied on public auth endpoints, Brevo webhook, public timetable share read (`publishing.controller.ts:52`), and `/health`/`/ready`/`/metrics` (`health.controller.ts:11`). Detailed endpoint-by-endpoint Zod + tenant audit continues in **R2**.

---

## 7. Web Pages Without Direct API Calls (`callsApi=False`)

- **Public / Auth / Status**: `app/page.tsx`, `app/account-status/page.tsx`, `app/invitations/[token]/page.tsx`, `app/public/[token]/page.tsx` -> Wire `invitations/[token]` and `public/[token]` to API services, remove demo defaults on `app/page.tsx` (**R4**).
- **Dev-only**: `app/design/page.tsx` -> Remove or gate (**R4**).
- **Project & Resource sub-pages**: `projects/[id]/{advanced,blueprint,canvas,compare,constraints,edit,final-validate,generate,validate,versions}`, `resources/changes`, `resources/[kind]/[id]` -> Verify child component API calls and centralize into feature hooks + API service layer (**R4**).

---

## 8. Queues, Processors & Schedulers

| Queue / Job | Producer Location | Processor / Scheduler Location | Target |
|---|---|---|---|
| `email` (`email.send`) | `auth.service.ts`, `people.service.ts`, `generation.service.ts` via `IOutbox` -> `MongoOutbox` | `apps/worker/src/main.ts` (`emailWorker`, `outboxTimer`) | Refactor worker into modular processors (`R5`) |
| `generation` / `generation-dlq` | `generation.service.ts:123` via `IJobQueue` (`BullMqJobQueue`) | `apps/worker/src/main.ts` (`generationWorker`, `generationDlq`) | Refactor into `apps/worker/src/processors/` (`R5`) |
| `institution-export` | `tenancy.service.ts:210` via `IJobQueue` | Missing dedicated processor in `apps/worker` | Add processor in `R5` |
| `cron` (schedulers) | `apps/worker/src/main.ts:33–43` | `apps/worker/src/main.ts` (`cronWorker`) | Extract to `apps/worker/src/schedulers/` (`R5`) |
| `cache.repair` | `resource-cache.ts:59,70` via `IOutbox` | Outbox relay | Wire processor in `R5` |
