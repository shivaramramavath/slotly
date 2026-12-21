# Runbook: Rotate Secrets

## Scope
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `BREVO_API_KEY`, `BREVO_WEBHOOK_SECRET`, `GROQ_API_KEY`, `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY`, `MONGO_URI`, `REDIS_URL`.

## Procedure
1. Generate new cryptographically random secrets in AWS Secrets Manager (`slotly-<env>/runtime`).
2. For JWT secrets, deploy with dual-key verification window or schedule a brief session invalidation notice during low traffic.
3. Roll `apps/api` and `apps/worker` ECS tasks so new environment secrets take effect.
4. Revoke old third-party API keys (Brevo, Groq, S3) after confirming zero traffic on old credentials.
5. Record rotation timestamp in platform audit log.
