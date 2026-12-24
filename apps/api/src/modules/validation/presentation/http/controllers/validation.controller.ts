import { Controller, ForbiddenException, Get, Inject, Param, Post } from '@nestjs/common';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { ValidationService } from '../../../application/services/validation.service.js';

@Controller('projects/:projectId/validation')
export class ValidationController {
  constructor(@Inject(ValidationService) private readonly service: ValidationService) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('DESIGNER')
  @Post('run')
  async run(@CurrentPrincipal() user: AuthPrincipal, @Param('projectId') projectId: string) {
    return this.service.runBlueprintValidation(this.requireInst(user), user.userId, projectId);
  }

  @RequireRole('DESIGNER')
  @Get('latest')
  async latest(@CurrentPrincipal() user: AuthPrincipal, @Param('projectId') projectId: string) {
    return this.service.getLatest(this.requireInst(user), projectId);
  }

  @RequireRole('DESIGNER')
  @Get('history')
  async history(@CurrentPrincipal() user: AuthPrincipal, @Param('projectId') projectId: string) {
    return this.service.getHistory(this.requireInst(user), projectId);
  }
}
