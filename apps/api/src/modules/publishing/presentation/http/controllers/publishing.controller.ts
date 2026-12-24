import { Body, Controller, ForbiddenException, Get, Inject, Param, Post, Query } from '@nestjs/common';
import { TogglePublicLinkSchema } from '@slotly/contracts';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, Public, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { PublishingService } from '../../../application/services/publishing.service.js';

@Controller()
export class PublishingController {
  constructor(@Inject(PublishingService) private readonly service: PublishingService) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('DESIGNER')
  @Post('projects/:projectId/timetables/versions/:versionId/publish')
  publish(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('projectId') projectId: string,
    @Param('versionId') versionId: string,
  ) {
    return this.service.publishVersion(
      this.requireInst(user),
      user.userId,
      user.email,
      projectId,
      versionId,
    );
  }

  @RequireRole('DESIGNER')
  @Post('projects/:projectId/timetables/versions/:versionId/public-link')
  togglePublicLink(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('projectId') projectId: string,
    @Param('versionId') versionId: string,
    @Body(new ZodValidationPipe(TogglePublicLinkSchema)) body: unknown,
  ) {
    return this.service.togglePublicLink(
      this.requireInst(user),
      user.userId,
      projectId,
      versionId,
      TogglePublicLinkSchema.parse(body),
    );
  }

  @Public()
  @Get('public/timetables/:token')
  getPublic(@Param('token') token: string) {
    return this.service.getPublicByToken(token);
  }

  @RequireRole('STUDENT')
  @Get('live/student')
  getStudentLive(
    @CurrentPrincipal() user: AuthPrincipal,
    @Query('sectionId') sectionId?: string,
  ) {
    return this.service.getStudentLive(this.requireInst(user), user.userId, sectionId);
  }

  @RequireRole('FACULTY')
  @Get('live/faculty')
  getFacultyLive(
    @CurrentPrincipal() user: AuthPrincipal,
    @Query('facultyId') facultyId?: string,
  ) {
    return this.service.getFacultyLive(this.requireInst(user), user.userId, facultyId);
  }

  @RequireRole('VIEWER')
  @Get('live/viewer')
  getViewerLive(
    @CurrentPrincipal() user: AuthPrincipal,
    @Query('projectId') projectId?: string,
  ) {
    return this.service.getViewerLive(this.requireInst(user), user.userId, projectId);
  }
}
