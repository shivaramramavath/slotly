# `apps/api` Architecture Overview

`apps/api` is a **modular monolith** built with NestJS using Clean / Hexagonal Architecture and strict module boundaries enforced by `.dependency-cruiser.cjs` and `apps/api/test/unit/architecture.unit.test.ts`.

## Top-Level Layout (`apps/api/src`)

```text
apps/api/src/
  main.ts                 # Bootstrap entrypoint only
  app.module.ts           # Composes ConfigModule, InfrastructureModule, HealthModule, and 17 feature modules
  bootstrap/              # app.factory.ts, configure-app.ts (pipes, filters, CORS, Swagger, sockets), shutdown.ts
  config/                 # AppConfigModule, AppConfigService (validated via @slotly/config)
  health/                 # HealthModule + HealthController (/health)
  shared/                 # Cross-cutting framework-agnostic & common utilities (cannot import feature modules)
    domain/               # Shared domain exceptions (DomainError)
    application/          # Shared ports (IUnitOfWork, IClock, IIdGenerator, ICache, IJobQueue, IEventBus, etc.) & tokens
    common/               # Decorators, pipes, filters, interceptors, middleware, clock/id-gen adapters
  infrastructure/         # Technical adapters & Nest infrastructure modules (cannot import feature modules)
    database/             # MongoClient, BaseRepository, migrations (0001+), collections, audit log, UnitOfWork
    cache/                # Redis cache adapter
    messaging/            # BullMQ queue adapter, Outbox, in-process EventBus
    websocket/            # Socket.IO RealtimeBroadcaster
    email/                # Brevo & Nodemailer adapters
    storage/              # MinIO object storage adapter
    solver/               # In-process worker-pool solver adapter
    observability/        # OpenTelemetry tracing setup
  modules/                # 17 bounded-context feature modules
```

## Feature Module Layout (`apps/api/src/modules/<feature>/`)

Every feature module follows the same 4-layer structure:

```text
<feature>/
  <feature>.module.ts     # NestJS module wiring providers & imports
  <feature>.tokens.ts     # Symbol injection tokens (exported first in index.ts)
  index.ts                # Public barrel API (the ONLY entry point other modules may import)
  README.md               # Module responsibility & invariants
  domain/                 # Pure domain entities, value objects, state machines, specifications, domain services (NO @nestjs/* imports)
  application/            # Use cases, application services, application-owned port interfaces (interfaces/), DTOs
  infrastructure/         # Persistence repositories (Mongo), cache, external adapters
  presentation/           # HTTP controllers, guards, decorators, WebSocket gateways
```

## Boundary Rules (`.dependency-cruiser.cjs`)
- `domain-no-framework-imports` (**error**): `modules/*/domain/**` must not import `@nestjs/*`.
- `modules-only-via-public-index` (**error**): Cross-module imports must go through `modules/<other>/index.ts` only.
- `shared-no-feature-imports` (**error**): `shared/**` must not import `modules/**`.
- `infrastructure-no-feature-imports` (**error**): `infrastructure/**` must not import `modules/**`.
- `no-circular-dependencies` (**warn**): Tracks circular dependencies across `apps/api/src`.

## ESM Barrel Ordering Rule
In `<feature>/index.ts`, export `<feature>.tokens.ts`, `domain/`, and `application/interfaces/` **before** `<Feature>Module` so circular Nest `forwardRef` imports never evaluate tokens as `undefined` at module load time.

## Tests (`apps/api/test/`)
- `test/unit/`: Pure unit tests, `architecture.unit.test.ts`, `contracts.unit.test.ts`, `baseline-snapshots.unit.test.ts`, and `test/unit/modules/<feature>/`.
- `test/integration/`: Integration tests per module under `test/integration/modules/<feature>/`.
- `test/contracts/`: Shared port contract suites.
- `test/support/`: Test-only fakes and `createTestAppModule` (never imported in `src/`).
