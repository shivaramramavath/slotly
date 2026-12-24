import { Body, Controller, ForbiddenException, Get, Inject, Param, Post } from '@nestjs/common';
import {
  CreateAvailabilityRequestSchema,
  DecideAvailabilityRequestSchema,
} from '@slotly/contracts';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { AvailabilityRequestsService } from '../../../application/use-cases/availability-requests/availability-requests.service.js';

@Controller('availability-requests')
export class AvailabilityRequestsController {
  constructor(
    @Inject(AvailabilityRequestsService) private readonly service: AvailabilityRequestsService,
  ) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('FACULTY')
  @Post()
  submit(
    @CurrentPrincipal() user: AuthPrincipal,
    @Body(new ZodValidationPipe(CreateAvailabilityRequestSchema)) body: unknown,
  ) {
    return this.service.submitRequest(
      user,
      this.requireInst(user),
      CreateAvailabilityRequestSchema.parse(body),
    );
  }

  @RequireRole('FACULTY')
  @Get('mine')
  listMine(@CurrentPrincipal() user: AuthPrincipal) {
    return this.service.listForFaculty(this.requireInst(user), user.userId);
  }

  @RequireRole('DESIGNER')
  @Get()
  listAll(@CurrentPrincipal() user: AuthPrincipal) {
    return this.service.listForDesigner(this.requireInst(user));
  }

  @RequireRole('DESIGNER')
  @Post(':id/decide')
  decide(
    @CurrentPrincipal() user: AuthPrincipal,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(DecideAvailabilityRequestSchema)) body: unknown,
  ) {
    return this.service.decide(
      user,
      this.requireInst(user),
      id,
      DecideAvailabilityRequestSchema.parse(body),
    );
  }
}
