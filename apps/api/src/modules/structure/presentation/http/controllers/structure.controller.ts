import { Body, Controller, ForbiddenException, Get, Inject, Put, Query } from '@nestjs/common';
import {
  InstitutionStructureInputSchema,
  InstitutionTypeSchema,
  type InstitutionStructureInput,
} from '@slotly/contracts';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { StructureService } from '../../../application/services/structure.service.js';
import { getLevelPreset } from '../../../domain/structure.rules.js';

@Controller('structure')
export class StructureController {
  constructor(@Inject(StructureService) private readonly structure: StructureService) {}

  @RequireRole('DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER')
  @Get()
  async getStructure(@CurrentPrincipal() principal: AuthPrincipal) {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return this.structure.getOrCreate(principal.institutionId);
  }

  @RequireRole('DESIGNER')
  @Get('preset')
  getPreset(@Query('type') type: string) {
    const parsed = InstitutionTypeSchema.safeParse(type);
    const t = parsed.success ? parsed.data : 'College';
    return { type: t, levels: getLevelPreset(t) };
  }

  @RequireRole('DESIGNER')
  @Put()
  async updateStructure(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(InstitutionStructureInputSchema))
    body: InstitutionStructureInput,
  ) {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return this.structure.updateStructure(principal, principal.institutionId, body);
  }
}
