import { Controller, ForbiddenException, Get, Inject, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { AnalyticsService } from '../../../application/services/analytics.service.js';

@Controller('analytics')
export class AnalyticsController {
  constructor(@Inject(AnalyticsService) private readonly service: AnalyticsService) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('DESIGNER')
  @Get('dashboard')
  dashboard(@CurrentPrincipal() user: AuthPrincipal) {
    return this.service.getDashboard(this.requireInst(user));
  }

  @RequireRole('DESIGNER')
  @Get('insights')
  insights(@CurrentPrincipal() user: AuthPrincipal, @Query('term') term?: string) {
    return this.service.getInsights(this.requireInst(user), term === 'last' ? 'last' : 'this');
  }

  @RequireRole('DESIGNER')
  @Get('reports')
  reports(@CurrentPrincipal() user: AuthPrincipal) {
    return this.service.getReports(this.requireInst(user));
  }

  @RequireRole('DESIGNER')
  @Get('reports/:key/export')
  async exportReport(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('key') key: string,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.service.exportReportWorkbook(
      this.requireInst(user),
      key,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }
}
