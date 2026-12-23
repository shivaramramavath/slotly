import { Controller, Get, Header, Inject, Query } from '@nestjs/common';
import { AuditLogQuerySchema, type AuditLogQuery } from '@slotly/contracts';
import { Tenant } from '../../../../../shared/common/decorators/tenant.decorator.js';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import { RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { ListAuditLogsQueryHandler } from '../../../application/use-cases/list-audit-logs/list-audit-logs.use-case.js';

@Controller('audit-logs')
export class AuditController {
  constructor(
    @Inject(ListAuditLogsQueryHandler) private readonly queryHandler: ListAuditLogsQueryHandler,
  ) {}

  @RequireRole('DESIGNER')
  @Get()
  list(
    @Tenant() institutionId: string,
    @Query(new ZodValidationPipe(AuditLogQuerySchema)) query: AuditLogQuery,
  ) {
    return this.queryHandler.execute(institutionId, query);
  }

  @RequireRole('DESIGNER')
  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="audit-log.csv"')
  exportCsv(
    @Tenant() institutionId: string,
    @Query(new ZodValidationPipe(AuditLogQuerySchema)) query: AuditLogQuery,
  ) {
    return this.queryHandler.exportCsv(institutionId, query);
  }
}
