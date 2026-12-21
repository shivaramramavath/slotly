# Slotly Launch Readiness Checklist

## 1. Security & Tenancy
- [x] **Cross-tenant isolation**: Verified via [`phase10-hardening.integration.test.ts`](file:///E:/Projects/Active/slotly/apps/api/src/shared/phase10-hardening.integration.test.ts) (`404` on cross-tenant project read) and tenant-prefixed MongoDB repository queries.
- [x] **5-role authorization matrix**: Verified for Designer, Faculty, Student, Viewer, and Super Admin (Super Admin blocked with `403` on `/projects` and allowed `200` on `/platform/overview`).
- [x] **CSV formula-injection protection**: [`sanitizeCsvCell`](file:///E:/Projects/Active/slotly/packages/contracts/src/http.ts) neutralizes leading `=`, `+`, `-`, `@`, `\t`, `\r` in audit CSV exports.
- [x] **Op schema upcasting**: [`upcastTimetableOp`](file:///E:/Projects/Active/slotly/packages/ops/src/timetable-ops.ts) normalizes v1/v2 `tt_ops` payloads.

## 2. Observability & Operations
- [x] **Health & Readiness**: `GET /health`, `GET /ready`, and `GET /metrics` (Prometheus text exposition) in [`health.controller.ts`](file:///E:/Projects/Active/slotly/apps/api/src/shared/presentation/health.controller.ts).
- [x] **Operational Runbooks**:
  - [Redis Loss](file:///E:/Projects/Active/slotly/docs/runbooks/redis-loss.md)
  - [MongoDB Failover](file:///E:/Projects/Active/slotly/docs/runbooks/mongo-failover.md)
  - [Stuck Generation](file:///E:/Projects/Active/slotly/docs/runbooks/stuck-generation.md)
  - [Bounced Email Flood](file:///E:/Projects/Active/slotly/docs/runbooks/bounced-email-flood.md)
  - [Restore Tenant](file:///E:/Projects/Active/slotly/docs/runbooks/restore-tenant.md)
  - [Rotate Secrets](file:///E:/Projects/Active/slotly/docs/runbooks/rotate-secrets.md)
  - [Rollback Release](file:///E:/Projects/Active/slotly/docs/runbooks/rollback-release.md)

## 3. Infrastructure, CI & Seed Data
- [x] **CI Pipeline**: [`.github/workflows/ci.yml`](file:///E:/Projects/Active/slotly/.github/workflows/ci.yml) (`node-ci`, `python-solver-ci`, `docker-build`).
- [x] **IaC**: [`infra/terraform/main.tf`](file:///E:/Projects/Active/slotly/infra/terraform/main.tf) (`dev`/`stage`/`prod`).
- [x] **Demo Seed**: `pnpm seed:demo` ([`scripts/seed-demo.mjs`](file:///E:/Projects/Active/slotly/scripts/seed-demo.mjs)) seeds `Aditya Institute` & `Aditya School`.
- [x] **Performance Benchmarks**: [`docs/PERF.md`](file:///E:/Projects/Active/slotly/docs/PERF.md).
- [x] **Deliberate Gaps**: [`docs/GAPS.md`](file:///E:/Projects/Active/slotly/docs/GAPS.md).
