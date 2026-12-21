# Runbook: MongoDB Replica Set Failover

## Symptoms
- API/worker logs show `MongoNotPrimaryError` or `WriteConcernError`.
- `/ready` fails MongoDB ping.

## Impact
- Project creation, Blueprint/Timetable op writes (`w:majority`), and publishing temporarily fail until primary election completes.

## Immediate Actions
1. Check replica set status (`rs.status()`) on the MongoDB cluster.
2. Confirm a new primary is elected (typically < 10s).
3. Monitor `apps/api` and `apps/worker` connection pools for automatic reconnection.

## Recovery & Verification
1. Verify `GET /ready` returns `200`.
2. Check `generation_jobs` for any job stuck in `running` during failover; mark timed-out jobs failed via worker watchdog or retry.
3. Confirm no partial publish states exist (all publish mutations run inside MongoDB multi-document transactions).
