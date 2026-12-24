import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { SaveVersionSchema, SubmitTimetableOpsSchema } from '@slotly/contracts';
import type { Response } from 'express';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { TimetableService } from '../../../application/services/timetable.service.js';

@Controller('projects/:projectId/timetables')
export class TimetablesController {
  constructor(@Inject(TimetableService) private readonly service: TimetableService) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('DESIGNER')
  @Get('draft')
  getLatestDraft(@CurrentPrincipal() user: AuthPrincipal, @Param('projectId') projectId: string) {
    return this.service.getLatestDraftForProject(this.requireInst(user), projectId);
  }

  @RequireRole('DESIGNER')
  @Get('versions')
  listVersions(@CurrentPrincipal() user: AuthPrincipal, @Param('projectId') projectId: string) {
    return this.service.listVersions(this.requireInst(user), projectId);
  }

  @RequireRole('DESIGNER')
  @Get('versions/:versionId')
  getVersion(@CurrentPrincipal() user: AuthPrincipal, @Param('versionId') versionId: string) {
    return this.service.getVersion(this.requireInst(user), versionId);
  }

  @RequireRole('DESIGNER')
  @Post('draft/:draftId/ops')
  submitOps(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('draftId') draftId: string,
    @Body(new ZodValidationPipe(SubmitTimetableOpsSchema)) body: unknown,
  ) {
    const parsed = SubmitTimetableOpsSchema.parse(body);
    return this.service.submitOps(user, this.requireInst(user), draftId, parsed.baseRev, parsed.ops);
  }

  @RequireRole('DESIGNER')
  @Post('draft/:draftId/checkpoint')
  checkpoint(@CurrentPrincipal() user: AuthPrincipal, @Param('draftId') draftId: string) {
    return this.service.checkpoint(this.requireInst(user), draftId);
  }

  @RequireRole('DESIGNER')
  @Post('draft/:draftId/final-validate')
  finalValidate(@CurrentPrincipal() user: AuthPrincipal, @Param('draftId') draftId: string) {
    return this.service.finalValidation(this.requireInst(user), draftId);
  }

  @RequireRole('DESIGNER')
  @Post('draft/:draftId/save-version')
  saveVersion(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('draftId') draftId: string,
    @Body(new ZodValidationPipe(SaveVersionSchema)) body: unknown,
  ) {
    return this.service.saveVersion(
      this.requireInst(user),
      user.userId,
      draftId,
      SaveVersionSchema.parse(body),
    );
  }

  @RequireRole('DESIGNER')
  @Post('versions/:versionId/restore')
  restoreVersion(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('projectId') projectId: string,
    @Param('versionId') versionId: string,
  ) {
    return this.service.restoreVersion(this.requireInst(user), user.userId, projectId, versionId);
  }

  @RequireRole('DESIGNER')
  @Get('diff')
  diffVersions(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('projectId') projectId: string,
    @Query('a') a: string,
    @Query('b') b: string,
  ) {
    return this.service.diffVersions(this.requireInst(user), projectId, a, b);
  }

  @RequireRole('DESIGNER', 'VIEWER', 'FACULTY', 'STUDENT')
  @Get('versions/:versionId/export')
  async exportVersion(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('projectId') projectId: string,
    @Param('versionId') versionId: string,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.service.exportWorkbook(
      this.requireInst(user),
      projectId,
      versionId,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }
}
