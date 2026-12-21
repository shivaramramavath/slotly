# PHASE 0: FOUNDATION (monorepo, ports and adapters, contracts, CI)

Attach: `00-master-context.md`. No PDF pages needed except the visual style (any page).

## Goal
A running, empty-but-wired skeleton where every later phase plugs in without restructuring: monorepo, shared packages, dependency boundaries, adapters with fakes, local infra, CI, and a design-system shell.

## Build

### 1. Monorepo
- pnpm workspaces + Turborepo. Node LTS. TypeScript strict, shared `tsconfig.base.json`, ESLint, Prettier, Husky + lint-staged, commitlint.
- Apps and packages exactly as in the master context. Python service in `services/solver` with `uv` or Poetry, `ruff`, `pytest`.
- `docker-compose.yml`: MongoDB as a **single-node replica set** (init script), Redis, Mailpit (dev SMTP viewer), MinIO (S3 compatible). One-command bootstrap: `pnpm dev`.
- `.env.example` per app, validated at start-up with Zod (`packages/config`). The app refuses to boot with invalid config.

### 2. `packages/contracts`
- Zod schemas and inferred types for: Role, MembershipStatus, AccountStatus, InvitationStatus, error format, pagination, idempotency header, Socket event envelopes (`BpEvent`, `EditorEvent`, `GenEvent`, `UserEvent`).
- Error format: `{ code, message, details?, requestId }`. Stable machine codes (`TENANT_FORBIDDEN`, `STALE_REV`, `VALIDATION_FAILED`, ...).

### 3. NestJS API skeleton (`apps/api`)
- Layering inside each module: `presentation` (controllers, gateways) → `application` (use cases, command services) → `domain` (entities, rules, ports) ; `infrastructure` (adapters) is outside domain.
- Global: request-id middleware, pino logging, Zod validation pipe, exception filter mapping to the error format, helmet, CORS allowlist, rate-limit module (Redis), idempotency interceptor (stores response by key for 24h), health and readiness endpoints, OpenTelemetry hooks.
- Empty module folders with README stubs for: auth, tenancy, people, structure, resources, projects, blueprint, constraints, validation, generation, timetables, publishing, notifications, audit, platform, ai.

### 4. Ports and adapters
Define the interfaces from the master context in `domain/ports`. Implement now:
- `ICache`: in-memory adapter and Redis adapter. Methods: `get`, `getOrLoad` (single-flight), `upsert` (compare-and-set on `v`), `patch`, `tombstone`, `indexAdd/Remove`, `mget`, `swapPointer`. TTL jitter helper.
- `IClock`, `IIdGenerator` (ULID), `IUnitOfWork` (Mongo transaction wrapper + fake).
- `IJobQueue` / `IScheduler`: BullMQ adapter + inline fake. Per-queue retry/backoff, dead-letter queue.
- `IEmailProvider`: `FakeEmailProvider` (stores messages, dev preview route) now; Brevo adapter in Phase 1.
- `IRealtimeBroadcaster`: Socket.IO adapter skeleton + recording fake.
- `IAuditLog`, `IOutbox` (Mongo collection + relay worker).
- A shared **contract-test suite** per port, run against the real and in-memory adapters (include race cases for `ICache.upsert`).

### 5. Persistence base
- `BaseRepository<T>`: mandatory `institutionId` in every filter; refuses calls without it unless explicitly platform-scoped (`PlatformRepository`). Soft-delete flag support. Optimistic version field.
- Index bootstrap runner. Migration runner (migrate-mongo or custom) with a `migrations/` folder.
- Test: wrong-tenant access returns nothing for every method.

### 6. Web skeleton (`apps/web`)
- Next.js App Router, Tailwind, shadcn. Design tokens from the PDF: near-black background with faint grid, text colours, outlined cards, mono uppercase label style, status chips, buttons (yellow primary, outlined secondary), tables, tabs, dialogs, toasts, empty states, stepper, progress bar, avatar, role chip.
- Components: `TopNav` (role-aware, dropdown groups Setup / Timetables / Manage with one-line descriptions), `PageHeader`, `Breadcrumb`, `StatusChip`, `DataTable`, `FormField`, `ConfirmDialog` (typed-confirmation variant), `Stepper`, `WorkflowBar` (6 stages), `EmptyState`, `Skeleton`.
- Middleware for role-based route guards (stub; wired in Phase 1). API client with TanStack Query, idempotency header, error mapping.
- Storybook (or a `/design` route) showing all components.

### 7. CI
- GitHub Actions: install, lint, typecheck, boundary check, unit tests, integration tests with service containers, build all apps, Python tests, a docker build.
- Dependency-boundary rule: domain/application may not import `mongoose|mongodb|ioredis|bullmq|socket.io|@getbrevo|langchain|@langchain|groq`.

## Acceptance criteria
- `pnpm i && pnpm dev` starts web, api, worker and infra. `/health` is green.
- A deliberate boundary violation fails CI.
- Contract tests pass for the cache, queue, outbox and repository ports on real and fake adapters.
- Config errors fail fast with a readable message.

## Do NOT
- Build any product feature yet. No auth, no screens beyond the design-system shell.
