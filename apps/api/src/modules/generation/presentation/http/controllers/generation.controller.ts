import { Body, Controller, ForbiddenException, Get, Inject, Param, Post } from '@nestjs/common';
import { StartGenerationSchema } from '@slotly/contracts';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { GenerationService } from '../../../application/services/generation.service.js';

@Controller()
export class GenerationController {
  constructor(@Inject(GenerationService) private readonly service: GenerationService) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('DESIGNER')
  @Post('projects/:projectId/generation-runs')
  async start(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(StartGenerationSchema)) body: unknown,
  ) {
    return this.service.startGeneration(
      this.requireInst(user),
      user.userId,
      user.email,
      projectId,
      StartGenerationSchema.parse(body),
    );
  }

  @RequireRole('DESIGNER')
  @Get('projects/:projectId/generation-runs')
  async list(@CurrentPrincipal() user: AuthPrincipal, @Param('projectId') projectId: string) {
    return this.service.listRuns(this.requireInst(user), projectId);
  }

  @RequireRole('DESIGNER')
  @Get('generation-runs/active')
  async listActive(@CurrentPrincipal() user: AuthPrincipal) {
    return this.service.listActiveRuns(this.requireInst(user));
  }

  @RequireRole('DESIGNER')
  @Get('projects/:projectId/generation-runs/:runId')
  async get(@CurrentPrincipal() user: AuthPrincipal, @Param('runId') runId: string) {
    return this.service.getRun(this.requireInst(user), runId);
  }

  @RequireRole('DESIGNER')
  @Post('projects/:projectId/generation-runs/:runId/cancel')
  async cancel(@CurrentPrincipal() user: AuthPrincipal, @Param('runId') runId: string) {
    return this.service.cancelRun(this.requireInst(user), user.userId, runId);
  }

  @RequireRole('DESIGNER')
  @Post('projects/:projectId/generation-runs/:runId/alternatives/:optionId/open-in-editor')
  async openInEditor(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('projectId') projectId: string,
    @Param('runId') runId: string,
    @Param('optionId') optionId: string,
  ) {
    return this.service.openOptionInEditor(
      this.requireInst(user),
      user.userId,
      projectId,
      runId,
      optionId,
    );
  }
}
