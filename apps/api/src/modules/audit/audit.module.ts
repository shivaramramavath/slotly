import { Module } from '@nestjs/common';
import { ListAuditLogsQueryHandler } from './application/list-audit-logs.query.js';
import { AUDIT_QUERY_REPO } from './domain/audit.port.js';
import { AuditQueryRepository } from './infrastructure/audit-query.repository.js';
import { AuditController } from './presentation/audit.controller.js';

@Module({
  controllers: [AuditController],
  providers: [
    { provide: AUDIT_QUERY_REPO, useClass: AuditQueryRepository },
    ListAuditLogsQueryHandler,
  ],
})
export class AuditModule {}
