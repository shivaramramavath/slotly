import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { SubmitBlueprintOpsSchema, type SubmitBlueprintOpsInput } from '@slotly/contracts';
import { ZodValidationPipe } from '../../../shared/presentation/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../auth/domain/entities.js';
import { CurrentPrincipal, RequireRole } from '../../auth/presentation/decorators.js';
import { BlueprintService } from '../application/blueprint.service.js';

@Controller('blueprints')
export class BlueprintController {
  constructor(@Inject(BlueprintService) private readonly blueprint: BlueprintService) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('DESIGNER')
  @Get(':id')
  getBlueprint(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.blueprint.getBlueprint(this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Get(':id/ops')
  listOps(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Query('since') since?: string,
  ) {
    return this.blueprint.listOpsSince(this.requireInst(principal), id, Number(since ?? 0));
  }

  @RequireRole('DESIGNER')
  @Post(':id/ops')
  @HttpCode(200)
  submitOps(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(SubmitBlueprintOpsSchema)) body: SubmitBlueprintOpsInput,
  ) {
    return this.blueprint.submitOps(
      principal,
      this.requireInst(principal),
      id,
      body.baseRev,
      body.ops,
    );
  }

  @RequireRole('DESIGNER')
  @Post(':id/undo')
  @HttpCode(200)
  undo(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.blueprint.undo(principal, this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Post(':id/redo')
  @HttpCode(200)
  redo(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.blueprint.redo(principal, this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Post(':id/validate')
  @HttpCode(200)
  validate(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.blueprint.validateBlueprint(this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Post(':id/auto-assign')
  @HttpCode(200)
  autoAssign(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.blueprint.autoAssign(this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Get(':id/layout')
  getLayout(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.blueprint.getLayout(this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Put(':id/layout')
  saveLayout(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Body() body: { positions: Record<string, { x: number; y: number }> },
  ) {
    return this.blueprint.saveLayout(this.requireInst(principal), id, body.positions ?? {});
  }
}
