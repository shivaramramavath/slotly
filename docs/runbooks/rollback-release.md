# Runbook: Rollback Release

## Triggers
- `/health` or `/ready` failure rate > 1% after deployment.
- Regression in solver validation, cross-tenant isolation, or auth.

## Procedure
1. Identify the last known-good container image tag (`web`, `api`, `worker`, `solver`) from CI/CD history.
2. Roll back ECS task definitions / deployments to the previous image tag.
3. Verify `GET /health`, `GET /ready`, and `GET /metrics` return `200` on all active tasks.
4. Note: All `bp_ops` and `tt_ops` carry `schemaVersion` and upcasters, and schema changes are additive, so code rollback is safe without destructive DB downgrades.
5. Open a post-incident entry and update `docs/GAPS.md` if any feature flag remains disabled.
