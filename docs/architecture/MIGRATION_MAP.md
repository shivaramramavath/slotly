# `apps/api` Architecture Migration Map (Old -> New)

This document maps every existing file/folder in `apps/api/src` to its target location in the modular monolith layout.

## 1. Root, Bootstrap, Config & Health
| Old Path | New Path | Notes |
|---|---|---|
| `src/main.ts` | `src/main.ts` | Bootstrap entrypoint only |
| `src/app.module.ts` | `src/app.module.ts` | Imports feature + infrastructure + config + health modules |
| `src/bootstrap/global-setup.ts` | `src/bootstrap/app.factory.ts`, `src/bootstrap/configure-app.ts`, `src/bootstrap/shutdown.ts` | Split factory, middleware/pipes/filters/CORS/swagger, graceful shutdown |
| `src/bootstrap/otel.ts` | `src/infrastructure/observability/tracing/otel.ts` | OpenTelemetry bootstrap |
| `src/core.module.ts` | Replaced by `src/infrastructure/*` modules | Database, Cache, Messaging, Websocket, Email, Storage, Solver, Observability |
| `src/shared/infrastructure/core-modules.ts` | Split into `src/infrastructure/*/*.module.ts` | One Nest module per infrastructure capability |
| `src/config/config.module.ts` | `src/config/config.module.ts` | Stays |
| `src/config/config.service.ts` | `src/config/config.service.ts` | Stays + per-concern config files (`database`, `redis`, `auth`, `mail`, `storage`, `solver`, `queues`, `cache`, `ai`, `observability`) |
| `src/shared/presentation/health.controller.ts` | `src/health/health.controller.ts` + `src/health/health.module.ts` | Dedicated health module |

## 2. Shared & Infrastructure
| Old Path | New Path | Notes |
|---|---|---|
| `src/common/decorators/tenant.decorator.ts` | `src/shared/common/decorators/tenant.decorator.ts` | Generic decorator |
| `src/common/errors/domain.error.ts` | `src/shared/domain/exceptions/domain.error.ts` | Base domain exception |
| `src/platform-core/events/event-bus.ts` | `src/shared/application/interfaces/event-bus.port.ts` + `src/infrastructure/messaging/events/in-process-event-bus.ts` | Port in `shared/application/interfaces`, impl in `infrastructure/messaging/events` |
| `src/platform-core/persistence/collections.ts` | `src/infrastructure/database/mongodb/collections.ts` | Central collection names |
| `src/shared/domain/ports/*.port.ts`, `tokens.ts` | `src/shared/application/interfaces/*.port.ts`, `tokens.ts` | Ports belong to application layer |
| `src/shared/infrastructure/persistence/base.repository.ts` | `src/infrastructure/database/mongodb/base.repository.ts` | Tenant-safe base repository |
| `src/shared/infrastructure/persistence/migrations/*` | `src/infrastructure/database/migrations/*` | Keep 0001+ numbering |
| `src/shared/infrastructure/adapters/cache-redis.adapter.ts` | `src/infrastructure/cache/redis/cache-redis.adapter.ts` | Cache module |
| `src/shared/infrastructure/adapters/job-queue-bullmq.adapter.ts` | `src/infrastructure/messaging/bullmq/job-queue-bullmq.adapter.ts` | Messaging module |
| `src/shared/infrastructure/adapters/outbox.adapter.ts` | `src/infrastructure/messaging/outbox/outbox.adapter.ts` | Messaging module |
| `src/shared/infrastructure/adapters/realtime-broadcaster.adapter.ts` | `src/infrastructure/websocket/realtime-broadcaster.adapter.ts` | Websocket module |
| `src/shared/infrastructure/adapters/email-brevo.adapter.ts`, `email-nodemailer.adapter.ts` | `src/infrastructure/email/brevo-email.adapter.ts`, `nodemailer-email.adapter.ts` | Email module |
| `src/shared/infrastructure/adapters/object-storage-minio.adapter.ts` | `src/infrastructure/storage/object-storage-minio.adapter.ts` | Storage module |
| `src/shared/infrastructure/adapters/solver-in-process.adapter.ts` | `src/infrastructure/solver/solver-in-process.adapter.ts` | Solver module |
| `src/shared/infrastructure/adapters/unit-of-work.adapter.ts` | `src/infrastructure/database/transactions/unit-of-work.adapter.ts` | Database module |
| `src/shared/infrastructure/adapters/audit-log.adapter.ts` | `src/infrastructure/database/mongodb/audit-log.adapter.ts` | Shared audit log writer |
| `src/shared/infrastructure/adapters/clock.adapter.ts`, `id-generator.adapter.ts` | `src/shared/common/utils/clock.adapter.ts`, `id-generator.adapter.ts` | Bound in core providers |
| `src/shared/presentation/http-exception.filter.ts` | `src/shared/common/filters/http-exception.filter.ts` | Global filter |
| `src/shared/presentation/idempotency.interceptor.ts` | `src/shared/common/interceptors/idempotency.interceptor.ts` | Global interceptor |
| `src/shared/presentation/request-id.middleware.ts` | `src/shared/common/middleware/request-id.middleware.ts` | Middleware |
| `src/shared/presentation/zod-validation.pipe.ts` | `src/shared/common/pipes/zod-validation.pipe.ts` | Pipe |

## 3. Feature Modules (`src/modules/<feature>`)
All 17 modules (`ai`, `analytics`, `audit`, `auth`, `blueprint`, `constraints`, `generation`, `notifications`, `people`, `platform`, `projects`, `publishing`, `resources`, `structure`, `tenancy`, `timetables`, `validation`) follow:
- `<feature>.module.ts`, `<feature>.tokens.ts`, `index.ts`, `README.md`
- `domain/` (`entities/`, `value-objects/`, `services/`, `specifications/`, `events/`, `exceptions/`, `enums/`)
- `application/` (`use-cases/<verb-noun>/`, `interfaces/*.port.ts`, `dto/`, `mappers/`, `services/` only for multi-use-case workflows)
- `infrastructure/` (`persistence/repositories/`, `persistence/documents/`, `persistence/mappers/`, `cache/`, `messaging/`, `external/`)
- `presentation/` (`http/controllers/`, `http/dto/`, `http/responses/`, `websocket/`, `consumers/`)

## 4. Tests & Support (`apps/api/test/`)
- `src/shared/__contracts__/*` -> `test/contracts/`
- `src/shared/architecture.unit.test.ts`, `src/shared/contracts.unit.test.ts` -> `test/unit/`
- `src/shared/phase10-hardening.integration.test.ts`, `src/shared/r3-empty-db.integration.test.ts` -> `test/integration/`
- `src/modules/<m>/*.unit.test.ts` -> `test/unit/modules/<m>/`
- `src/modules/<m>/*.integration.test.ts` -> `test/integration/modules/<m>/`
- `test/support/*` -> stays in `test/support/` (fakes & in-memory adapters only)

## Status
Migration completed across all 17 feature modules, `shared/`, `infrastructure/`, `health/`, `bootstrap/`, and `test/`. Boundary rules (`domain-no-framework-imports`, `modules-only-via-public-index`, `shared-no-feature-imports`, `infrastructure-no-feature-imports`) are enforced at `error` level in `.dependency-cruiser.cjs`.
