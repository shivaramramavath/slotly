import type { AuditLogQuery } from '@slotly/contracts';
import type { AuditEntry } from '../../../../shared/application/interfaces/audit-log.port.js';

export const AUDIT_QUERY_REPO = Symbol('AUDIT_QUERY_REPO');

export interface IAuditQueryRepository {
  queryByInstitution(institutionId: string, query: AuditLogQuery): Promise<AuditEntry[]>;
}
