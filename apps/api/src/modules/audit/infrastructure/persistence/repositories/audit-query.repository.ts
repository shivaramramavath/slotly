import { Inject, Injectable } from '@nestjs/common';
import type { AuditLogQuery } from '@slotly/contracts';
import type { AuditEntry, IAuditLog } from '../../../../../shared/application/interfaces/audit-log.port.js';
import { CORE_TOKENS } from '../../../../../shared/application/interfaces/tokens.js';
import type { IAuditQueryRepository } from '../../../application/interfaces/audit-query.port.js';

@Injectable()
export class AuditQueryRepository implements IAuditQueryRepository {
  constructor(@Inject(CORE_TOKENS.AUDIT_LOG) private readonly auditLog: IAuditLog) {}

  async queryByInstitution(institutionId: string, query: AuditLogQuery): Promise<AuditEntry[]> {
    const all = await this.auditLog.listByInstitution(institutionId, query.limit);
    return all.filter((entry) => {
      if (query.actorId && entry.actorId !== query.actorId) return false;
      if (query.action && entry.action !== query.action) return false;
      if (query.from && entry.createdAt < new Date(query.from)) return false;
      if (query.to && entry.createdAt > new Date(query.to)) return false;
      return true;
    });
  }
}
