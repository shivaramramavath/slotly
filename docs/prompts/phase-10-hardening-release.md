# PHASE 10: HARDENING, SECURITY, OBSERVABILITY, PERFORMANCE, RELEASE

Attach: `00-master-context.md`. No new screens. This phase proves the system is safe to launch.

## 10.1 Security review (fix everything found)
- OWASP ASVS L2 checklist pass; dependency audit; secret scanning; SAST in CI.
- Tenant isolation: automated suite that, for **every** repository method and **every** HTTP/socket endpoint, calls with a wrong-tenant identity and asserts no data and a 403/404. Fail CI on any new endpoint missing the tenant test.
- Auth: token hashing verified, refresh reuse detection, CSRF on cookie mutations, Socket.IO origin allowlist, rate limits on login, invites, import, export, AI. Account enumeration tests.
- Authorization: role x route x resource matrix test (generated from CASL). Super Admin content-access test (must be denied without a grant).
- Uploads: size and MIME limits, CSV formula-injection sanitising on export, virus scan hook.
- Headers/CSP, secure cookies, HSTS, no sensitive data in logs (log redaction tests).
- Brevo webhook: bearer verification, replay protection.
- Institution delete: 14-day soft delete + restore verified; per-tenant backup and **tested restore** runbook.

## 10.2 Reliability
- Idempotency keys on every mutating HTTP call (verified by tests).
- Dead-letter queues with an admin view (Super Admin Usage page reads them) and a replay tool.
- Outbox relay at-least-once with idempotent consumers; chaos tests (kill API, Redis, worker, Mongo primary step-down) during active editing and generation: no acked op lost, no duplicate publish, runs resume or fail cleanly.
- Reconciler jobs: cache vs Mongo version drift, op-log vs materialized view drift, stuck runs/emails. Metrics on every reconcile finding.
- Socket reliability: reconnect storms, sticky sessions behind the load balancer, graceful shutdown that drains sockets and finishes in-flight ops.
- Op schema evolution: add a v2 of one op, ship an upcaster, replay an old project in CI.

## 10.3 Performance
- Targets (record actual numbers in `docs/PERF.md`): API p95 < 300 ms for reads, socket ack p95 < 150 ms, editor drag feedback < 50 ms client-side, solver 150-section benchmark within the agreed budget, 500 concurrent editors, 5,000 concurrent read-only viewers.
- Load tests (k6 or Artillery): socket editing, publish fan-out, import of 10k rows, export of large timetables.
- Cache metrics reviewed: hit ratio per pattern, CAS rejections, write-behind lag. Only add the P2 cache features (negative caching, incremental counters, write-around tuning) where metrics justify them. Keep each cache phase behind a feature flag.
- Mongo: explain plans for every list query; compound indexes start with `institutionId`; TTL indexes for sessions and one-time tokens; snapshot chunking verified for large institutions.

## 10.4 Observability
- OpenTelemetry traces across web -> API -> worker -> solver with request IDs; Sentry; pino JSON logs; Prometheus + Grafana dashboards: API latency/errors, socket connections/acks, queue depth/age per queue, run durations by stage, cache metrics, email delivery/bounce rate, AI latency/token spend.
- Alerts: failed-run rate, DLQ growth, write-behind lag, Redis memory, Mongo replication lag, email bounce spike, solver timeouts.
- Audit completeness check: every state-changing use case writes an audit entry (test via a decorator registry).

## 10.5 Quality
- Playwright e2e for the full master workflow (sign-up -> publish -> faculty/student/viewer see it), plus failure paths (invalid option, generation failure, expired invitation, suspended account).
- Accessibility audit (axe in CI), keyboard-only run of Blueprint and Editor, colour-contrast check, reduced-motion support.
- Visual regression of key screens against the PDF (screenshot tests).
- Seed + demo script that recreates the PDF's sample institution (Aditya Institute, Aditya School) in one command.

## 10.6 Deployment
- Containers: `web`, `api`, `worker`, `solver` (separately autoscaled CPU pool, queue-depth based), managed MongoDB replica set, managed Redis (persistence + failover), S3/R2, Brevo.
- IaC (Terraform or Pulumi), environments dev/stage/prod, secrets manager, zero-downtime migrations (expand/contract), blue-green or rolling releases with health gates, feature flags (AI assistant, canvas co-presence, each cache phase).
- Runbooks in `docs/runbooks/`: Redis loss, Mongo failover, stuck generation, bounced-email flood, restoring one tenant, rotating secrets, rolling back a release.
- Final checklist file `docs/LAUNCH.md` with every item above ticked and linked to evidence.

## Acceptance criteria
- All CI gates green: lint, types, boundaries, unit, integration, e2e, a11y, security scans, load-test thresholds.
- Chaos suite passes with zero lost acknowledged ops.
- A fresh clone can deploy to staging from the runbook alone.
- Open questions in `docs/GAPS.md` reviewed with the product owner (student strength vs enrolment, faculty availability request rule, support-access consent, DPDP review).
