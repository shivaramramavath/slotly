import { Body, Controller, ForbiddenException, Get, Inject, Param, Post, Put } from '@nestjs/common';
import { UpdateConstraintSetSchema } from '@slotly/contracts';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { ConstraintsService } from '../../../application/services/constraints.service.js';

@Controller('projects/:projectId/constraints')
export class ConstraintsController {
  constructor(@Inject(ConstraintsService) private readonly service: ConstraintsService) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('DESIGNER')
  @Get()
  async get(@CurrentPrincipal() user: AuthPrincipal, @Param('projectId') projectId: string) {
    return this.service.getProjectConstraints(this.requireInst(user), projectId);
  }

  @RequireRole('DESIGNER')
  @Put()
  async update(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(UpdateConstraintSetSchema)) body: unknown,
  ) {
    return this.service.updateProjectConstraints(
      this.requireInst(user),
      user.userId,
      projectId,
      UpdateConstraintSetSchema.parse(body),
    );
  }

  @RequireRole('DESIGNER')
  @Get('reset-preview')
  async previewReset(@CurrentPrincipal() user: AuthPrincipal, @Param('projectId') projectId: string) {
    return this.service.previewReset(this.requireInst(user), projectId);
  }

  @RequireRole('DESIGNER')
  @Post('reset')
  async reset(@CurrentPrincipal() user: AuthPrincipal, @Param('projectId') projectId: string) {
    return this.service.resetToDefaults(this.requireInst(user), user.userId, projectId);
  }
}
