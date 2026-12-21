# Runbook: Bounced Email Flood

## Symptoms
- Sudden spike in Brevo bounce webhooks, `email_suppressions` inserts, or `outbox_emails` failures.

## Immediate Actions
1. Check `GET /platform/overview` and `outbox_emails` collection for error codes (`hard_bounce`, `rate_limit`, `blocked`).
2. Verify Brevo sender reputation, SPF/DKIM/DMARC records, and API quota.
3. Confirm hard-bounced addresses are automatically written to `email_suppressions` so they are skipped on future sends.

## Recovery & Verification
1. Pause bulk invitation batches if a domain-wide block is active.
2. Reprocess legitimate transient (`soft_bounce`) outbox items once the provider clears throttling.
3. Audit `audit_logs` for any compromised Designer account sending mass invites.
