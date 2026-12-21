# Slotly Architecture

Slotly is a multi-tenant SaaS monorepo built with **pnpm** and **Turborepo**.

## Workspace Layout

```text
apps/
  api/        NestJS modular monolith (HTTP + Socket.IO, produces BullMQ jobs)
  worker/     Standalone BullMQ background worker (12 queues, DLQs, schedulers, health/metrics)
  web/        Next.js App Router frontend (role-grouped routes, features/*, shared/*)
packages/
  config/     Typed Zod configuration schemas (shared by API, Worker, Web)
  contracts/  Shared Zod schemas, DTOs, domain constants, and role types
  ops/        Pure Blueprint & Timetable op reducers (shared by browser, API, AI dry-run)
  validation/ Rule engine & 12 hard / 8 soft constraint evaluators
services/
  solver/     Python FastAPI + OR-Tools CP-SAT solver microservice
scripts/
  ci/         CI verification gates (no-mock-data, check-gates)
  seed/       Profile-based deterministic CLI seeders (college, school, coaching)
```

## High-Level Data & Job Flow

```mermaid
flowchart LR
  Web["apps/web (Next.js)"] -->|HTTPS + Cookies/CSRF| API["apps/api (NestJS)"]
  Web -->|Socket.IO| API
  API -->|Read/Write| Mongo["MongoDB (Replica Set)"]
  API -->|Cache / PubSub / BullMQ Enqueue| Redis["Redis"]
  Worker["apps/worker (BullMQ)"] -->|Consume Queues + Cron| Redis
  Worker -->|Read/Write + Outbox Relay| Mongo
  Worker -->|HTTP /solve| Solver["services/solver (OR-Tools)"]
  Worker -->|Gen Progress PubSub| Redis
```

## Ports & Adapters + Tenancy

- **Domain & Application** layers import only port interfaces (`ICache`, `IJobQueue`, `IEmailProvider`, `IStorage`, `ISolver`, `IAuditLog`, `IOutbox`) and `@slotly/contracts` / `@slotly/validation` / `@slotly/ops`.
- **Boundary enforcement**: `.dependency-cruiser.cjs` forbids `domain/` and `application/` from importing `infrastructure/`, `presentation/`, or infrastructure SDKs (`mongodb`, `ioredis`, `bullmq`, `socket.io`, Brevo, LangChain).
- **Multi-tenancy**: All institution-scoped collections store `institutionId` as the leading index key (`migrations/0001`–`0010`), enforced through `BaseRepository` and CASL `@RequireRole` / `@Tenant` guards.
- **Test Fakes**: All `Fake*` / `InMemory*` adapters live in `apps/api/test/support/` and are never imported by production bundles (verified by `pnpm ci:gates`).

## Web Structure (`apps/web/src`)

- `app/`: Next.js App Router role groups (`(public)`, `(onboarding)`, `(designer)`, `(faculty)`, `(student)`, `(viewer)`, `(admin)`, `(settings)`, `(shared)`) with centralized `RoleGroupGuard`.
- `config/`: Typed `routes.ts`, `nav.config.ts`, `env.ts`, and `public-env.ts`.
- `features/`: Feature slices (`dashboard`, `blueprint`, `institution`, `people`, `resources`, etc.) owning `api/`, `hooks/`, and `components/`.
- `shared/`: Design-system primitives, layout guards, and status chip mappers (`shared/` cannot import `features/`).

## Worker Structure (`apps/worker/src`)

- `queues/queue.registry.ts`: Single source of queue names, DLQs, concurrency, and retry/backoff from `@slotly/config`.
- `processors/`: One processor + unit-testable handler per queue (`email`, `generation`, `outbox`, `import`, `export`, `publish`, `cache`, `analytics`, `notifications`, `maintenance`, `reconcile`, `cron`).
- `schedulers/schedule.catalog.ts`: Idempotent BullMQ `upsertJobScheduler` definitions.
- `health/health.server.ts`: `/healthz`, `/readyz`, and Prometheus `/metrics` on `WORKER_HEALTH_PORT`.
