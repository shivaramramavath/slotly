import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  AddPersonRequestSchema,
  ChangePersonRoleSchema,
  PeopleListQuerySchema,
  type AddPersonRequest,
  type ChangePersonRole,
  type PeopleListQuery,
} from '@slotly/contracts';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { buildRolesMatrixFromCasl } from '../../../../auth/domain/roles-matrix.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { PeopleService } from '../../../application/services/people.service.js';

@Controller()
export class PeopleController {
  constructor(@Inject(PeopleService) private readonly people: PeopleService) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('DESIGNER')
  @Get('people')
  listPeople(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query(new ZodValidationPipe(PeopleListQuerySchema)) query: PeopleListQuery,
  ) {
    return this.people.listPeople(this.requireInst(principal), query);
  }

  @RequireRole('DESIGNER')
  @Post('people/invite')
  invitePerson(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(AddPersonRequestSchema)) body: AddPersonRequest,
  ) {
    return this.people.invitePerson(principal, this.requireInst(principal), body);
  }

  @RequireRole('DESIGNER')
  @Post('people/invitations/:id/resend')
  @HttpCode(200)
  resendInvitation(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.people.resendInvitation(principal, this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Post('people/invitations/:id/revoke')
  @HttpCode(200)
  revokeInvitation(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.people.revokeInvitation(principal, this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Post('people/:id/suspend')
  @HttpCode(200)
  suspend(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.people.suspendMember(principal, this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Post('people/:id/reactivate')
  @HttpCode(200)
  reactivate(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.people.reactivateMember(principal, this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER')
  @Patch('people/:id/role')
  changeRole(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ChangePersonRoleSchema)) body: ChangePersonRole,
  ) {
    return this.people.changeMemberRole(principal, this.requireInst(principal), id, body.role);
  }

  @RequireRole('DESIGNER')
  @Delete('people/:id')
  remove(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.people.removeMember(principal, this.requireInst(principal), id);
  }

  @RequireRole('DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER', 'SUPER_ADMIN')
  @Get('roles/matrix')
  getRolesMatrix() {
    return { rows: buildRolesMatrixFromCasl() };
  }
}
