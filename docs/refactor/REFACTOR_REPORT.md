# Slotly Refactor Report

## R1: Audit, Mock-Data Inventory, Configuration Layer & Composition Root

### 1. Audit Summary
- Wrote [`docs/refactor/AUDIT.md`](file:///E:/Projects/Active/slotly/docs/refactor/AUDIT.md) covering all 8 required scans: `process.env` / `os.environ` / `import.meta.env` usage, hard-coded domain literals, `Fake*`/`InMemory*`/`Stub*` classes in production paths, empty directories, boundary lint & >250-line files, missing migrations (`0007`+), web pages without direct API calls, and worker queues/schedulers.

### 2. What Moved & Changed
- **Centralized Zod Config (`packages/config`, `apps/api/src/config`, `apps/worker/src/config`, `apps/web/src/config`)**:
  - Split configuration into 14 domain-specific Zod schemas under [`packages/config/src/schemas/`](file:///E:/Projects/Active/slotly/packages/config/src/schemas/app.schema.ts), composed into frozen `AppConfig`, `WorkerConfig`, `WebClientConfig`, and `WebServerConfig` in [`packages/config/src/index.ts`](file:///E:/Projects/Active/slotly/packages/config/src/index.ts).
  - Enforced production strictness (`NODE_ENV=production` rejects weak/placeholder/default secrets without echoing secret values) and fail-fast aggregated validation errors.
  - Added `.env.example` generator (`pnpm config:example`) and [`config.schema.test.ts`](file:///E:/Projects/Active/slotly/packages/config/src/config.schema.test.ts).
  - Wired [`AppConfigModule.forRoot()`](file:///E:/Projects/Active/slotly/apps/api/src/config/config.module.ts) and [`AppConfigService`](file:///E:/Projects/Active/slotly/apps/api/src/config/config.service.ts) across `main.ts`, `CoreModule`, auth, AI, people, generation, notifications, and all 5 WebSocket gateways.
  - Centralized worker config in [`apps/worker/src/config/index.ts`](file:///E:/Projects/Active/slotly/apps/worker/src/config/index.ts) using the same shared schemas, and web client/server config in [`apps/web/src/config/env.ts`](file:///E:/Projects/Active/slotly/apps/web/src/config/env.ts).
  - Added ESLint `no-restricted-properties` rule in [`eslint.config.mjs`](file:///E:/Projects/Active/slotly/eslint.config.mjs) banning `process.env` outside `**/config/**`, `packages/config/src/**`, `**/*.test.*`, and `**/test/**`.
- **Composition Root & Moving Fakes to `apps/api/test/support/`**:
  - Moved `FakeEmailProvider`, `FakeSolverAdapter`, `InMemoryCache`, `InMemoryObjectStorageAdapter`, `InlineFakeJobQueue`, `FakeClock`, `FakeIdGenerator`, `InMemoryAuditLog`, `InMemoryOutbox`, `FakeUnitOfWork`, `InMemoryTenantRepository`, `FakeLlmProvider`, and `StubFirstProjectCreator` to [`apps/api/test/support/`](file:///E:/Projects/Active/slotly/apps/api/test/support/create-test-app.ts).
  - Added real adapters [`BrevoEmailAdapter`](file:///E:/Projects/Active/slotly/apps/api/src/shared/infrastructure/adapters/email-brevo.adapter.ts), [`MailpitSmtpAdapter`](file:///E:/Projects/Active/slotly/apps/api/src/shared/infrastructure/adapters/email-mailpit-smtp.adapter.ts), and [`DisabledLlmAdapter`](file:///E:/Projects/Active/slotly/apps/api/src/modules/ai/infrastructure/disabled-llm.adapter.ts).
  - Extracted dynamic modules (`CacheModule`, `EmailModule`, `SolverModule`, `StorageModule`, `QueueModule`) in [`core-modules.ts`](file:///E:/Projects/Active/slotly/apps/api/src/shared/infrastructure/core-modules.ts) and wired `createTestAppModule` for integration tests.
  - Added CI production bundle check in [`.github/workflows/ci.yml`](file:///E:/Projects/Active/slotly/.github/workflows/ci.yml) verifying `apps/api/dist` contains no `InMemory` or `Fake` classes.
- **Migrations (`0007`–`0010`)**:
  - Added [`0007_timetables_and_publishing_indexes.ts`](file:///E:/Projects/Active/slotly/apps/api/src/shared/infrastructure/persistence/migrations/0007_timetables_and_publishing_indexes.ts), [`0008_notifications_and_outbox_indexes.ts`](file:///E:/Projects/Active/slotly/apps/api/src/shared/infrastructure/persistence/migrations/0008_notifications_and_outbox_indexes.ts), [`0009_platform_analytics_and_ai_indexes.ts`](file:///E:/Projects/Active/slotly/apps/api/src/shared/infrastructure/persistence/migrations/0009_platform_analytics_and_ai_indexes.ts), [`0010_sessions_ttl_and_idempotency_indexes.ts`](file:///E:/Projects/Active/slotly/apps/api/src/shared/infrastructure/persistence/migrations/0010_sessions_ttl_and_idempotency_indexes.ts), and config-driven runner [`migrations/index.ts`](file:///E:/Projects/Active/slotly/apps/api/src/shared/infrastructure/persistence/migrations/index.ts).

### 3. Patterns Applied & Why
- **Dynamic Modules + Provider Factory (`core-modules.ts`, `AppConfigModule`)**: Replaces ad-hoc `process.env` branching in `CoreModule` with config-driven adapter selection (`MailpitSmtpAdapter` in dev SMTP vs `BrevoEmailAdapter`, `GroqLlmProvider` vs `DisabledLlmAdapter`).
- **Adapter (`BrevoEmailAdapter`, `MailpitSmtpAdapter`, `DisabledLlmAdapter`)**: Isolates third-party transport/LLM specifics behind `IEmailProvider` and `ILlmProvider`.

### 4. Deferred to R2–R5
- Splitting oversized services/files (>250 lines), removing empty `audit/*` folders, and applying Command/Query/Strategy/State patterns (**R2–R3**).
- Removing hard-coded UI defaults/placeholders and introducing feature components, hooks, and API services in `apps/web` (**R4**).
- Extracting BullMQ processors and schedulers from `apps/worker/src/main.ts` (**R5**).

---

## R2: API Restructure with SOLID and Design Patterns

### 1. What Moved & Changed
- Recorded full old -> new mapping in [`docs/refactor/MIGRATION_MAP.md`](file:///E:/Projects/Active/slotly/docs/refactor/MIGRATION_MAP.md).
- Added [`bootstrap/global-setup.ts`](file:///E:/Projects/Active/slotly/apps/api/src/bootstrap/global-setup.ts), [`bootstrap/otel.ts`](file:///E:/Projects/Active/slotly/apps/api/src/bootstrap/otel.ts), [`common/errors/domain.error.ts`](file:///E:/Projects/Active/slotly/apps/api/src/common/errors/domain.error.ts), [`common/decorators/tenant.decorator.ts`](file:///E:/Projects/Active/slotly/apps/api/src/common/decorators/tenant.decorator.ts), [`platform-core/persistence/collections.ts`](file:///E:/Projects/Active/slotly/apps/api/src/platform-core/persistence/collections.ts), and [`platform-core/events/event-bus.ts`](file:///E:/Projects/Active/slotly/apps/api/src/platform-core/events/event-bus.ts).
- Removed `apps/api/src/tree.txt` and populated `apps/api/src/modules/audit/` (`domain/`, `application/`, `infrastructure/`).
- Split monolithic services across `auth`, `tenancy`, `platform`, `resources`, `projects`, `constraints`, `blueprint`, `generation`, `timetables`, and `publishing`, and added [`ValidationRuleRegistry`](file:///E:/Projects/Active/slotly/apps/api/src/modules/validation/domain/rule-registry.ts) with an OCP unit test in [`validation.unit.test.ts`](file:///E:/Projects/Active/slotly/apps/api/src/modules/validation/validation.unit.test.ts).

### 2. Patterns Applied & Why
- **Facade + Single-Responsibility Services (`auth`, `tenancy`, `resources`, `generation`, `timetables`, `publishing`)**: Reduced `auth.service.ts` (813 -> ~125 lines), `timetable.service.ts` (508 -> 336), `publishing.service.ts` (400 -> 275), `resource.service.ts` (367 -> 289), `import-export.service.ts` (330 -> 253) while preserving 100% of existing module exports and HTTP/WS contracts.
- **State Machine (`institution-lifecycle.state.ts`)**: Explicit transition table for `ACTIVE` / `SUSPENDED` / `DEACTIVATED` throwing `DomainConflictError` on invalid transitions.
- **Specification (`resource.specifications.ts`)**: Composable `MinNotAboveMaxSpec` and `SessionsTimesConsecutiveEqualsPeriodsSpec`.
- **Strategy + Registry (`import-row-validator.strategy.ts`, `resource-export.service.ts`, `rule-registry.ts`)**: Per-kind row validators, CSV export formatters, and extensible validation stages (`ValidationRuleRegistry.register`) without modifying core orchestration.
- **Single Source of Truth (`permissions.catalog.ts`)**: Shared between CASL `AbilityFactory` and `buildRolesMatrixFromCasl()`.
- **Port & Adapter (`ITimetableWorkbookExporter` -> `ExcelTimetableExporter`)**: Resolved `depcruise` application -> infrastructure boundary violation for `exceljs`.
- **Observer (`IEventBus` / `InProcessEventBus`)**: Decoupled domain event publishing port wired in `CoreModule`.

### 3. Deferred
- Remaining files slightly above 250 lines (`timetable.service.ts` 336, `generation-pipeline.ts` 294, `resource.service.ts` 289, `auth.controller.ts` 279, `publishing.service.ts` 275, `projects.service.ts` 266, `platform-mongo.repository.ts` 264, `blueprint.service.ts` 254, `import-export.service.ts` 253) and full `shared/` -> `platform-core/` directory rename can be finalized incrementally alongside R3/R5 without breaking existing module imports.

---

## R3: Remove All Mock Data, Make Everything Dynamic

### 1. What Moved & Changed
- **Removed Runtime Mock Data & Placeholders**:
  - Removed hard-coded sample hierarchy nodes (`CSE-A`) from [`structure.service.ts`](file:///E:/Projects/Active/slotly/apps/api/src/modules/structure/application/structure.service.ts) (`nodes: []` on fresh institution).
  - Removed `apps/web/src/components/auth/role-home-placeholder.tsx` and `apps/web/src/app/design/page.tsx`; removed `/design` from [`middleware.ts`](file:///E:/Projects/Active/slotly/apps/web/src/middleware.ts), [`account-menu.tsx`](file:///E:/Projects/Active/slotly/apps/web/src/components/auth/account-menu.tsx), and [`top-nav.tsx`](file:///E:/Projects/Active/slotly/apps/web/src/components/ui/top-nav.tsx) (which now routes to real `/faculty`, `/availability`, `/student`, `/viewer`, `/admin/*`, and `/analytics` pages).
  - Removed all demo defaults (`Aditya Institute`, `Dr. Rao`, `Priya R.`, `FAC-0112`, `CSE-A`) and `Math.random()` ID generators across `apps/web/src/`.
  - Added shared 4-state wrapper [`DataStateView`](file:///E:/Projects/Active/slotly/apps/web/src/components/ui/data-state-view.tsx) (loading skeleton, empty state, error with retry + requestId, success).
- **Seed Tooling (`scripts/seed/`)**:
  - Created [`scripts/seed/seed.ts`](file:///E:/Projects/Active/slotly/scripts/seed/seed.ts) (`pnpm seed --profile=college|school|coaching --institution="Name"`), [`builders.ts`](file:///E:/Projects/Active/slotly/scripts/seed/factories/builders.ts), and profiles [`college.profile.ts`](file:///E:/Projects/Active/slotly/scripts/seed/profiles/college.profile.ts), [`school.profile.ts`](file:///E:/Projects/Active/slotly/scripts/seed/profiles/school.profile.ts), [`coaching.profile.ts`](file:///E:/Projects/Active/slotly/scripts/seed/profiles/coaching.profile.ts) driving real application services and refusing `NODE_ENV=production` without `--force-i-know`.
- **Guards & Empty-DB Verification**:
  - Added [`scripts/ci/no-mock-data.sh`](file:///E:/Projects/Active/slotly/scripts/ci/no-mock-data.sh) + [`no-mock-data-allowlist.txt`](file:///E:/Projects/Active/slotly/scripts/ci/no-mock-data-allowlist.txt).
  - Added [`r3-empty-db.integration.test.ts`](file:///E:/Projects/Active/slotly/apps/api/src/shared/r3-empty-db.integration.test.ts) walking GET endpoints on an empty DB across roles.

### 2. Deferred to R4
- Per-page MSW unit test suite (`apps/web/test/msw/`) and Playwright empty-institution smoke test will be added alongside the R4 web feature/hooks/service restructure.


---

## R4: Web Restructure (Next.js App Router) with SOLID & Patterns

### What was done
1. **Route groups (zero URL changes)**:
   - Reorganized all 54 routes under `apps/web/src/app/` into Next.js App Router role/concern groups: `(public)`, `(onboarding)`, `(designer)`, `(faculty)`, `(student)`, `(viewer)`, `(admin)`, `(settings)`, and `(shared)`.
   - Added centralized `RoleGroupGuard` (`apps/web/src/shared/layout/role-guard.tsx`, verifying `/me` and redirecting unauthenticated/unauthorized users) in `(designer)/layout.tsx`, `(faculty)/layout.tsx`, `(student)/layout.tsx`, `(viewer)/layout.tsx`, and `(admin)/layout.tsx`.
   - Added `apps/web/src/config/routes.test.ts` snapshot-verifying all 54 route URLs remain unchanged.
2. **Typed config & strategy layers**:
   - `apps/web/src/config/routes.ts`: typed route builders for all 54 routes.
   - `apps/web/src/config/nav.config.ts`: `DESIGNER_NAV` and `NAV_BY_ROLE` strategy map; updated `apps/web/src/components/ui/top-nav.tsx` to consume `NAV_BY_ROLE[role]` instead of inline duplicate arrays.
   - `apps/web/src/config/public-env.ts`: re-exports validated `clientEnv`.
   - `apps/web/src/shared/data-states/status-chip.map.ts`: `STATUS_CHIP_MAP` and `mapStatusToChip` strategy helper.
   - `apps/web/src/features/blueprint/hooks/use-blueprint.ts`: `useBlueprintFacade()` facade wrapping `useBlueprintStore`.
3. **Feature extractions & thin pages**:
   - Extracted `apps/web/src/features/dashboard/` (`api/dashboard.api.ts`, `hooks/use-dashboard.ts`, `components/dashboard-view.tsx`) using TanStack Query (`useQuery` / `useMutation`) and `routes.*`, thinning `(designer)/dashboard/page.tsx` to 5 lines.
   - Extracted feature view containers for the largest onboarding/designer/settings pages into `apps/web/src/features/{institution,people,resources}/components/` (`setup-wizard-view.tsx`, `institution-structure-view.tsx`, `institution-settings-view.tsx`, `manage-people-view.tsx`, `new-resource-view.tsx`, `resources-library-view.tsx`), leaving each corresponding `page.tsx` as a 5-line wrapper.

### Verification
- `pnpm exec turbo build --concurrency=2`: 7/7 packages built cleanly (`@slotly/web` Next.js production build succeeded).
- `pnpm lint`, `pnpm typecheck`, `pnpm lint:boundaries`: all exited 0.
- `pnpm exec turbo test:unit --concurrency=2`: passed (`@slotly/web` 3/3 test files including `routes.test.ts`).
- `pnpm test:integration`: 12/12 files (27/27 tests) passed.
- PowerShell `no-mock-data` scan over `apps/{web,api,worker}/src`: clean.

### Deferred / Notes
- `msw` and `@testing-library/react` are not yet installed in `apps/web`; per-page MSW unit tests and Playwright role-matrix e2e tests remain deferred until test dependencies are added.
- Remaining medium-sized `page.tsx` files (`projects/[id]/*`, `analytics/*`, `admin/*`) still live directly in their route folders and can be incrementally moved into `features/` containers without URL changes.


---

## R5: Worker App (`apps/worker`) Refactor

### What was done
1. **Shared queue configuration & registry**:
   - Extended `packages/config/src/schemas/queue.schema.ts` and `packages/config/src/index.ts` with queue names (`import`, `export`, `outbox`, `publish`, `cache`, `analytics`, `notifications`, `maintenance`, `reconcile`, `cron`, `email`, `generation`), concurrency settings, `workerHealthPort`, and configurable cron expressions (`minuteReconcileCron`, `hourlyMaintenanceCron`, `nightlyRollupCron`, `dailySuspensionCron`).
   - Added `apps/worker/src/queues/queue.registry.ts` (`buildQueueRegistry`) so every queue has a single source of truth for name, DLQ name, concurrency, and retry/backoff options.
2. **Common utilities, lifecycle, health & metrics**:
   - `apps/worker/src/common/logger.ts`: Pino structured logger attaching `jobId`, `queue`, `institutionId`, and `requestId`.
   - `apps/worker/src/common/errors.ts`: `PermanentJobError` (extending BullMQ `UnrecoverableError`) for non-retriable domain/payload errors routed directly to DLQ.
   - `apps/worker/src/common/idempotency.ts`: deterministic job ID builders (`generation_<runId>`, `email_<emailLogId>`, `outbox_<eventId>`, etc.) compliant with BullMQ v5 job ID rules.
   - `apps/worker/src/bootstrap/lifecycle.ts`: graceful shutdown on `SIGINT`/`SIGTERM` closing timers, workers, queues, health server, Redis, and MongoDB.
   - `apps/worker/src/health/health.server.ts`: `/healthz`, `/readyz` (Mongo + Redis ping), and `/metrics` (Prometheus text format) on `WORKER_HEALTH_PORT`.
3. **Modular processors, handlers, schedulers & replay CLI**:
   - `apps/worker/src/processors/base.processor.ts`: `createQueueWorker` base adapter handling structured logging, active/processed/failed/dlq metrics, and DLQ routing.
   - Dedicated processors & unit-testable handlers for all 12 queues: `email`, `generation` (including cooperative Redis cancel check `slotly:gen_cancel:<runId>`), `outbox`, `import`, `export`, `publish`, `cache`, `analytics`, `notifications`, `maintenance`, `reconcile`, and `cron`.
   - `apps/worker/src/schedulers/schedule.catalog.ts`: idempotent `upsertJobScheduler` registrations from config cron expressions.
   - `apps/worker/src/cli/replay.ts` (`pnpm --filter @slotly/worker worker:replay --queue=<name> --id=<jobId>`).
   - Removed `apps/worker/src/tree.txt` and thinned `apps/worker/src/main.ts` to config load + `startWorker(cfg)`.
4. **Tests**:
   - Unit tests: `main.test.ts` (boot & `ConfigValidationError`), `email.handler.test.ts`, `outbox-relay.handler.test.ts`, `generation.handler.test.ts`, `maintenance.handler.test.ts`.
   - Integration test: `worker.integration.test.ts` verifying `/healthz`, `/readyz`, `/metrics`, outbox-to-email end-to-end delivery, and idempotent scheduler upserts against MongoDB + Redis.


---

## R6: Verification Gates, Guards & Pattern Audit

### CI Gates & Architecture Tests Added
1. `scripts/ci/check-gates.mjs` (`pnpm ci:gates`) & `.github/workflows/ci.yml`:
   - Fails on raw `process.env` outside `**/config/**`, `packages/config/**`, and test/contract files.
   - Fails on `os.environ` in `services/solver` outside `settings.py`.
   - Fails on prohibited mock/demo literals (`faker`, `Math.random(`, `Aditya`, `Priya`, `Karthik`, `Dr. Rao`, `FAC-0`, `CSE-A`, `dummy`, `lorem`) outside tests/allowlist.
   - Fails if `apps/api/dist` or `apps/worker/dist` contains `InMemory*`, `Fake*`, or `Stub*`.
   - Fails if `apps/api/src/modules` instantiates `new Worker(...)`.
2. `.dependency-cruiser.cjs` (`pnpm lint:boundaries`):
   - Enforces domain/application isolation in `apps/api` and `apps/worker`.
   - Enforces `apps/web/src/shared` cannot import `apps/web/src/features`, and `apps/web/src` cannot import `apps/api` or `apps/worker`.
3. ArchUnit-style tests:
   - `apps/api/src/shared/architecture.unit.test.ts`: verifies `@RequireRole` / `@Roles` / `@Public` / `@UseGuards` on every controller, tenant safety on every Mongo repository, zero `new Worker(` in `modules/`, and sequential migrations `0001`–`0010`.
   - `apps/worker/src/architecture.unit.test.ts`: verifies every queue in `buildQueueRegistry` has a DLQ, positive concurrency, and a processor wired in `worker.ts`.

### Pattern Audit
| Pattern | Implementing Classes / Modules | Problem Solved |
|---|---|---|
| **Factory / Provider Factory** | `CoreModule` (`apps/api/src/core.module.ts`), `buildQueueRegistry` (`apps/worker/src/queues/queue.registry.ts`) | Selects Redis/Brevo/Mailpit/S3/BullMQ adapters & queue configs from `@slotly/config` without leaking env branching into services. |
| **Strategy** | `NAV_BY_ROLE` (`apps/web/src/config/nav.config.ts`), `STATUS_CHIP_MAP` (`apps/web/src/shared/data-states/status-chip.map.ts`), `ValidationService` rules (`packages/validation`) | Eliminates role/status/rule switch duplication; new roles, statuses, or rules are additive entries. |
| **Facade** | `useBlueprintFacade` (`apps/web/src/features/blueprint/hooks/use-blueprint.ts`) | Unifies Guided and Canvas blueprint views behind a single store/action surface. |
| **Adapter** | `BrevoEmailAdapter`, `MailpitSmtpAdapter`, `RedisCacheAdapter`, `BullMqJobQueue`, `SolverHttpAdapter`, `createQueueWorker` (`apps/worker/src/processors/base.processor.ts`) | Isolates third-party SDKs and BullMQ boilerplate behind clean ports and thin worker handlers. |
| **Chain of Responsibility / Pipeline** | `GenerationPipeline` & `GenerationStage` (`apps/api/src/modules/generation/application/generation-stages.ts`) | Breaks multi-stage generation orchestration into ordered, testable stages. |
| **State** | `InstitutionStateMachine` / `ProjectStateMachine` | Enforces explicit valid status transitions (`ACTIVE` -> `SUSPENDED` -> `ACTIVE`, `DEACTIVATED`). |
| **Repository + Unit of Work** | `BaseRepository`, `PlatformRepository`, `MongoUnitOfWork` | Guarantees `institutionId` scoping on every tenant query and transactional multi-collection writes. |
| **Command + Memento (Op Log)** | `applyBlueprintOps` / `applyTimetableOps` (`packages/ops`) | Single pure reducer shared by browser, API, and AI dry-run with write-through op log. |
| **Observer / Outbox** | `outbox` collection + `pollAndRelayOutboxOnce` (`apps/worker/src/processors/outbox/outbox-relay.handler.ts`) | Decouples transactional domain state changes from asynchronous email/queue delivery. |

### Patterns Considered and Rejected
- **Full NestJS CQRS CommandBus/QueryBus across every CRUD endpoint**: Rejected in favor of focused application services and handlers to avoid boilerplate indirection where single-use-case methods are already concise.
- **Separate NestJS `ApplicationContext` inside `apps/worker`**: Rejected in favor of lightweight pure TypeScript + `MongoClient` + `BullMQ` + `Pino` composition in `apps/worker/src/worker.ts`, keeping worker startup fast, memory-light, and straightforward to unit/integration test.

### Deferred Items
- `knip` / `depcheck` automation and ESLint `max-lines` / `complexity` tuning across legacy large files can be tightened incrementally per module.
- `msw` + `@testing-library/react` per-page web unit tests and full Playwright role-matrix e2e suite await installation of `msw` / `@testing-library/react` / Playwright browsers.
