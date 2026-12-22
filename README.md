# Slotly

Multi-tenant timetable planning, validation, solver generation, and publishing platform for schools and colleges.

## Quick Start (Development)

1. Copy the `.env.example` files for each app (`apps/api/.env`, `apps/worker/.env`, `apps/web/.env.local`, `services/solver/.env`) and fill in secrets.
2. Start infrastructure and apps:
   ```bash
   pnpm dev
   ```
3. Seed sample data (`Aditya Institute` and `Aditya School`):
   ```bash
   pnpm seed:demo
   ```

## Local Services & Dev Inbox

- **Web**: http://localhost:3000
- **API**: http://localhost:3001
- **Worker Health / Metrics**: http://localhost:9091/readyz
- **Solver (OR-Tools)**: http://localhost:8000/health
- **Mailpit (Dev Email Inbox)**: http://localhost:8025 (SMTP on `127.0.0.1:1025`, used automatically by Nodemailer when `EMAIL_PROVIDER=smtp`)

## Demo Accounts (after `pnpm seed:demo`)

| Role | Name | Email | Password |
|---|---|---|---|
| Super Admin (`SUPER_ADMIN`) | Slotly Ops | `ops@slotly.app` | `SlotlyDemo!2026` |
| Designer (`DESIGNER`) | Priya R. | `priya@aditya.edu` | `SlotlyDemo!2026` |
| Faculty (`FACULTY`) | Dr. Anand Rao | `rao@aditya.edu` | `SlotlyDemo!2026` |
| Student (`STUDENT`) | Meena S. | `meena@aditya.edu` | `SlotlyDemo!2026` |
| Viewer (`VIEWER`) | Suresh B. | `viewer@aditya.edu` | `SlotlyDemo!2026` |

## Login Troubleshooting

If the login screen shows **"Unable to reach the server"** or **"Unable to log in right now"**:

1. **Check API health**: `curl http://localhost:3001/health` and `curl http://localhost:3001/ready`. If unreachable, check `apps/api` startup logs for `ConfigValidationError` (for example, `EMAIL_PROVIDER=fake` is rejected; use `EMAIL_PROVIDER=smtp` in development).
2. **Check CORS & URLs**: Ensure `apps/web/.env.local` `NEXT_PUBLIC_API_URL` matches the API port (`http://localhost:3001`) and `apps/api/.env` `CORS_ORIGINS` includes the web origin (`http://localhost:3000`).
3. **Ensure users exist**: Run `pnpm seed:demo` (or sign up via `/signup`) to populate verified accounts in your configured MongoDB database.
4. **Rate limiting (`429`)**: Repeated failed logins lock the account/IP for `LOGIN_LOCKOUT_MINUTES` (default 15 minutes).
