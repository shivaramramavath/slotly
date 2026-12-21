# Contributing to Slotly

## Where New Code Goes

- **API (`apps/api/src/modules/<context>/`)**:
  - `domain/`: entities, value objects, domain rules, repository interfaces (zero framework/SDK imports).
  - `application/`: command/query handlers and orchestrations.
  - `infrastructure/`: Mongo repositories (`BaseRepository` / `PlatformRepository`) and external adapters.
  - `presentation/`: thin controllers (`@RequireRole` / `@Public` + `ZodValidationPipe`) and gateways.
- **Worker (`apps/worker/src/`)**:
  - `processors/<queue>/`: thin BullMQ processor adapter + pure unit-testable handler.
  - `schedulers/`: BullMQ `upsertJobScheduler` entries driven by `@slotly/config`.
- **Web (`apps/web/src/`)**:
  - `app/(role-group)/`: thin Next.js App Router pages (`< 30` lines) composing feature views.
  - `features/<feature>/`: `api/`, `hooks/` (TanStack Query), and `components/`.
  - `shared/`: reusable UI primitives, layout guards, and mappers (must not import `features/`).

## Adding Extensions

- **New validation rule**: Implement a rule evaluator in `packages/validation` and register it in the rule list; add unit tests.
- **New generation stage**: Add a `GenerationStage` implementation in `apps/api/src/modules/generation/application/generation-stages.ts` and register it in the pipeline array.
- **New worker queue**: Add its name/concurrency to `packages/config/src/schemas/queue.schema.ts`, register it in `apps/worker/src/queues/queue.registry.ts`, add `processors/<name>/`, and wire it in `apps/worker/src/worker.ts` (enforced by `architecture.unit.test.ts`).
- **New adapter**: Implement the port interface from `apps/api/src/shared/domain/ports/`, bind it in `core.module.ts`, and run the shared contract test suite against both real and fake adapters.

## Required Checks Before Opening a PR

```bash
pnpm build
pnpm lint
pnpm typecheck
pnpm lint:boundaries
pnpm ci:gates
pnpm test:unit
pnpm test:integration
```
