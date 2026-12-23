# Audit Module

- **Purpose**: Read-only institutional audit log query and CSV export.
- **Public API** (`index.ts`): `AuditModule`, `AUDIT_TOKENS`, `AUDIT_QUERY_REPO`, `IAuditQueryRepository`, `ListAuditLogsQueryHandler`.
- **Use cases**: `application/use-cases/list-audit-logs/list-audit-logs.use-case.ts` (`execute`, `exportCsv`).
- **Ports & Adapters**: `IAuditQueryRepository` implemented by `AuditQueryRepository` (delegates to `CORE_TOKENS.AUDIT_LOG`).
- **Routes**: `GET /audit-logs`, `GET /audit-logs/export` (`@RequireRole('DESIGNER')`).
