import { Inject, Injectable } from '@nestjs/common';
import { sanitizeCsvCell, type AuditLogQuery } from '@slotly/contracts';
import { AUDIT_QUERY_REPO, type IAuditQueryRepository } from '../../interfaces/audit-query.port.js';

@Injectable()
export class ListAuditLogsQueryHandler {
  constructor(
    @Inject(AUDIT_QUERY_REPO) private readonly repo: IAuditQueryRepository,
  ) {}

  async execute(institutionId: string, query: AuditLogQuery) {
    const entries = await this.repo.queryByInstitution(institutionId, query);
    return { entries };
  }

  async exportCsv(institutionId: string, query: AuditLogQuery): Promise<string> {
    const entries = await this.repo.queryByInstitution(institutionId, query);
    const header = 'id,createdAt,actorId,actorRole,action,targetType,targetId,requestId';
    const rows = entries.map((e) =>
      [
        e.id,
        e.createdAt.toISOString(),
        e.actorId,
        e.actorRole,
        e.action,
        e.targetType,
        e.targetId,
        e.requestId ?? '',
      ]
        .map(sanitizeCsvCell)
        .join(','),
    );
    return [header, ...rows].join('\n');
  }
}
