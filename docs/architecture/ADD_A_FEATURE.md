# How to Add a New Feature Module to `apps/api`

1. **Create the module folder** under `apps/api/src/modules/<feature>/`:
   - `<feature>.tokens.ts`: define Symbol tokens (`export const <FEATURE>_TOKENS = { ... } as const;`).
   - `domain/`: pure TypeScript entities, value objects, domain services, enums, and state machines. Never import `@nestjs/*`, `mongodb`, `ioredis`, or `bullmq`.
   - `application/interfaces/`: port interfaces (`I<Feature>Repository`, etc.) and re-export tokens if convenient.
   - `application/use-cases/<verb-noun>/` and/or `application/services/`: use-case handlers and orchestrations.
   - `infrastructure/persistence/repositories/`: MongoDB repositories extending `BaseRepository` with `institutionId` tenant scoping on every query.
   - `presentation/http/controllers/`: HTTP controllers with `@RequireRole(...)` or `@Public()` on every route handler and Zod validation pipes.
   - `<feature>.module.ts`: wire controllers, token bindings, and exported services.
   - `index.ts`: export tokens, domain types, interfaces, and services **first**, and `<Feature>Module` **last**.
   - `README.md`: document ownership, invariants, and external dependencies.

2. **Register the module** in `apps/api/src/app.module.ts`:
   - Import `<Feature>Module` from `./modules/<feature>/index.js` and add it to `FEATURE_MODULES`.

3. **Add tests** under `apps/api/test/`:
   - Unit tests in `apps/api/test/unit/modules/<feature>/`.
   - Integration tests in `apps/api/test/integration/modules/<feature>/` using `test/support/create-test-app.ts`.

4. **Verify all gates**:
   - `pnpm --filter @slotly/api build`
   - `pnpm --filter @slotly/api test:unit`
   - `pnpm lint:boundaries`
   - `pnpm ci:gates`
