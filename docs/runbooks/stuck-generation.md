# Runbook: Stuck Timetable Generation Job

## Symptoms
- A project remains in `Generating` status beyond expected solver time (> 60s for large timetables).
- Worker logs show solver timeout or dead-lettered `generation` jobs.

## Immediate Actions
1. Inspect `generation_jobs` in MongoDB for the `projectId` and check `status`, `updatedAt`, and `errorMessage`.
2. Check `services/solver` health (`/health`) and CPU utilization.
3. Inspect BullMQ dead-letter queue (`generation-dlq`) for failed job payloads and stack traces.

## Recovery & Verification
1. If the solver crashed or timed out, verify `generation_jobs` is marked `failed` with a user-safe message so the Designer can retry.
2. If a job is orphaned in `running` with no active worker, update its status to `failed` and reset project status from `Generating` if needed.
3. Trigger a fresh generation run and verify `/metrics` + completion event via Socket.IO.
