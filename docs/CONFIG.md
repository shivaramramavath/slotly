# Slotly Configuration Reference

All environment variables are validated at startup via `@slotly/config` (`packages/config/src/schemas/`). Direct `process.env` reads outside `config/` are blocked by ESLint and `pnpm ci:gates`.

Run `pnpm config:example` to regenerate `.env.example` from the schemas.

| Variable | Type | Default | Apps | Secret | Notes |
|---|---|---|---|---|---|
| `NODE_ENV` | `development \| test \| production` | `development` | All | No | Enables strict secret checks in `production` |
| `PORT` | `number` | `4000` | API | No | HTTP + Socket.IO listen port |
| `BASE_URL` | `string (url)` | `http://localhost:3000` | API | No | Public web origin for email links |
| `LOG_LEVEL` | `string` | `info` | API, Worker | No | Pino log level |
| `CORS_ORIGINS` | `string (csv)` | `http://localhost:3000` | API | No | Allowed CORS origins |
| `MONGO_URI` | `string` | — (required) | API, Worker | Yes | MongoDB connection string |
| `REDIS_URL` | `string` | — (required) | API, Worker, Solver | Yes | Redis connection string |
| `JWT_ACCESS_SECRET` | `string (>=32 chars)` | Dev default only | API | Yes | Must be strong in `production` |
| `JWT_REFRESH_SECRET` | `string (>=32 chars)` | Dev default only | API | Yes | Must be strong in `production` |
| `CSRF_SECRET` | `string (>=32 chars)` | Dev default only | API | Yes | Must be strong in `production` |
| `MAIL_TRANSPORT` | `brevo \| smtp` | `smtp` | API, Worker | No | `smtp` uses Mailpit in dev |
| `BREVO_API_KEY` | `string` | Optional | API, Worker | Yes | Required when `MAIL_TRANSPORT=brevo` |
| `MAIL_SENDER_EMAIL` | `string (email)` | `noreply@slotly.local` | API, Worker | No | Outbound sender address |
| `S3_ENDPOINT` | `string` | `http://localhost:9000` | API, Worker | No | MinIO / S3 endpoint |
| `S3_BUCKET` | `string` | `slotly` | API, Worker | No | Object storage bucket |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | `string` | Dev defaults only | API, Worker | Yes | Must be strong in `production` |
| `SOLVER_URL` | `string (url)` | `http://localhost:8000` | API, Worker | No | OR-Tools FastAPI solver URL |
| `GROQ_API_KEY` | `string` | Optional | API | Yes | Enables Slotly AI assistant |
| `QUEUE_EMAIL_NAME` .. `QUEUE_CRON_NAME` | `string` | `email`, `generation`, etc. | API, Worker | No | Shared queue names |
| `QUEUE_EMAIL_CONCURRENCY` | `number` | `5` | Worker | No | Email worker concurrency |
| `QUEUE_GENERATION_CONCURRENCY` | `number` | `2` | Worker | No | Generation worker concurrency |
| `WORKER_HEALTH_PORT` | `number` | `9091` | Worker | No | `/healthz`, `/readyz`, `/metrics` port |
| `CRON_MINUTE_RECONCILE` | `string` | `* * * * *` | Worker | No | Blueprint drift reconcile cron |
| `CRON_HOURLY_MAINTENANCE` | `string` | `0 * * * *` | Worker | No | Invitation expiry cron |
| `CRON_NIGHTLY_ROLLUP` | `string` | `0 2 * * *` | Worker | No | Nightly stuck-email & rollup cron |
| `CRON_DAILY_SUSPENSION` | `string` | `0 3 * * *` | Worker | No | Daily suspension review cron |
| `NEXT_PUBLIC_API_URL` | `string (url)` | `http://localhost:4000` | Web | No | Public API URL for browser |
| `NEXT_PUBLIC_SOCKET_URL` | `string (url)` | `http://localhost:4000` | Web | No | Public Socket.IO URL |
