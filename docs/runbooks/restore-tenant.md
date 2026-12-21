# Runbook: Restore Single Tenant Data

## Symptoms
- Accidental archival/corruption or legal/support restore request for a single `institutionId`.

## Rules
- Never overwrite another tenant's documents; every query and restore filter MUST include `institutionId`.
- Published timetable snapshots are immutable.

## Procedure
1. Provision an isolated scratch MongoDB instance from the latest point-in-time snapshot.
2. Export only documents matching `{ institutionId: "<target_id>" }` across tenant collections (`institutions`, `memberships`, `academic_nodes`, `subjects`, `faculty`, `rooms`, `projects`, `bp_ops`, `tt_ops`, `timetable_versions`, `generation_jobs`, `audit_logs`).
3. Validate referential integrity and `institutionId` parity before importing into production.
4. Log a `platform.tenant_restore` entry in `audit_logs`.
