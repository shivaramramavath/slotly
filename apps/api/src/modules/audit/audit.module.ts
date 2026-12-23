import { Module } from '@nestjs/common';
import { AUDIT_QUERY_REPO } from './application/interfaces/audit-query.port.js';
import { ListAuditLogsQueryHandler } from './application/use-cases/list-audit-logs/list-audit-logs.use-case.js';
import { AuditQueryRepository } from './infrastructure/persistence/repositories/audit-query.repository.js';
import { AuditController } from './presentation/http/controllers/audit.controller.js';

@Module({
  controllers: [AuditController],
  providers: [
    { provide: AUDIT_QUERY_REPO, useClass: AuditQueryRepository },
    ListAuditLogsQueryHandler,
  ],
  exports: [ListAuditLogsQueryHandler],
})
export class AuditModule {}
