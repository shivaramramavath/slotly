# Runbook: Redis Loss or Eviction

## Symptoms
- `/ready` returns `503` with Redis check failing.
- BullMQ generation/email queues stall; Socket.IO multi-node broadcasts stop.

## Impact
- Cached reads fall back to MongoDB (higher latency).
- New generation jobs and queued emails wait until Redis is restored.
- Published timetables and MongoDB `bp_ops` / `tt_ops` are unaffected.

## Immediate Actions
1. Verify Redis connectivity (`redis-cli -u $REDIS_URL ping`) and check memory/OOM metrics.
2. If managed Redis failed over, wait 15–30s for DNS/endpoint convergence and verify `GET /ready`.
3. Restart `apps/worker` and `apps/api` instances if BullMQ/Socket.IO clients remain in a disconnected state.

## Recovery & Verification
1. Confirm `GET /ready` returns `200`.
2. Re-enqueue any pending `outbox_emails` with `status = "pending"` that missed a Redis BullMQ trigger.
3. Verify `slotly_process_uptime_seconds` and generation queue depth stabilize.
