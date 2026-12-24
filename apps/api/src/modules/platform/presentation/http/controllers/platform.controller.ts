import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  CreateSupportCaseSchema,
  GrantSupportAccessSchema,
  PlatformInstitutionStatusActionSchema,
  ReviewTemplateSchema,
} from '@slotly/contracts';
import type { Response } from 'express';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { PlatformService } from '../../../application/services/platform.service.js';

@Controller()
export class PlatformController {
  constructor(@Inject(PlatformService) private readonly service: PlatformService) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('SUPER_ADMIN')
  @Get('platform/overview')
  overview() {
    return this.service.getOverview();
  }

  @RequireRole('SUPER_ADMIN')
  @Get('platform/institutions')
  institutions(@Query('status') status?: string, @Query('search') search?: string) {
    return this.service.listInstitutions(status, search);
  }

  @RequireRole('SUPER_ADMIN')
  @Post('platform/institutions/:id/status')
  changeStatus(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(PlatformInstitutionStatusActionSchema)) body: unknown,
  ) {
    return this.service.changeInstitutionStatus(
      user.userId,
      id,
      PlatformInstitutionStatusActionSchema.parse(body),
    );
  }

  @RequireRole('SUPER_ADMIN')
  @Get('platform/usage')
  usage() {
    return this.service.getUsage();
  }

  @RequireRole('SUPER_ADMIN')
  @Get('platform/audit-log')
  auditLog(@Query('search') search?: string) {
    return this.service.getAuditLog(search);
  }

  @RequireRole('SUPER_ADMIN')
  @Get('platform/audit-log/export')
  async exportAuditCsv(@Query('search') search: string | undefined, @Res() res: Response) {
    const csv = await this.service.exportAuditCsv(search);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="slotly-platform-audit.csv"');
    res.send(csv);
  }

  @RequireRole('SUPER_ADMIN')
  @Get('platform/templates')
  templates() {
    return this.service.listTemplates();
  }

  @RequireRole('SUPER_ADMIN')
  @Post('platform/templates/:id/review')
  reviewTemplate(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ReviewTemplateSchema)) body: unknown,
  ) {
    return this.service.reviewTemplate(user.userId, id, ReviewTemplateSchema.parse(body));
  }

  @RequireRole('SUPER_ADMIN')
  @Get('platform/support/cases')
  supportCases() {
    return this.service.listSupportCases();
  }

  @RequireRole('SUPER_ADMIN')
  @Post('platform/support/cases')
  createSupportCase(
    @CurrentPrincipal() user: AuthPrincipal,
    @Body(new ZodValidationPipe(CreateSupportCaseSchema)) body: unknown,
  ) {
    return this.service.createSupportCase(user.userId, CreateSupportCaseSchema.parse(body));
  }

  @RequireRole('SUPER_ADMIN')
  @Get('platform/support/grants')
  listAllGrants() {
    return this.service.listSupportGrants();
  }

  @RequireRole('SUPER_ADMIN')
  @Get('platform/support/grants/:grantId/inspect')
  inspectWithGrant(@CurrentPrincipal() user: AuthPrincipal, @Param('grantId') grantId: string) {
    return this.service.inspectWithGrant(user.userId, grantId);
  }

  // Designer-side Support Grants & Compliance
  @RequireRole('DESIGNER')
  @Get('support/grants')
  listInstGrants(@CurrentPrincipal() user: AuthPrincipal) {
    return this.service.listSupportGrants(this.requireInst(user));
  }

  @RequireRole('DESIGNER')
  @Post('support/grants')
  grantSupport(
    @CurrentPrincipal() user: AuthPrincipal,
    @Body(new ZodValidationPipe(GrantSupportAccessSchema)) body: unknown,
  ) {
    return this.service.grantSupportAccess(
      this.requireInst(user),
      user.userId,
      GrantSupportAccessSchema.parse(body),
    );
  }

  @RequireRole('DESIGNER')
  @Delete('support/grants/:grantId')
  revokeSupport(@CurrentPrincipal() user: AuthPrincipal, @Param('grantId') grantId: string) {
    return this.service.revokeSupportAccess(this.requireInst(user), user.userId, grantId);
  }

  @RequireRole('DESIGNER')
  @Get('compliance/export')
  exportCompliance(@CurrentPrincipal() user: AuthPrincipal) {
    return this.service.exportCompliance(this.requireInst(user));
  }

  @RequireRole('DESIGNER')
  @Post('compliance/students/:userId/anonymise')
  anonymiseStudent(@CurrentPrincipal() user: AuthPrincipal, @Param('userId') userId: string) {
    return this.service.anonymiseStudent(this.requireInst(user), user.userId, userId);
  }
}
