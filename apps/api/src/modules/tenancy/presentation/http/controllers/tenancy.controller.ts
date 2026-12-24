import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  DeleteInstitutionSchema,
  FirstProjectStubInputSchema,
  InstitutionStructureInputSchema,
  TransferOwnershipSchema,
  UpdateInstitutionProfileSchema,
  WizardDraftSaveSchema,
  WizardStep1SubmitSchema,
  type DeleteInstitution,
  type FirstProjectStubInput,
  type InstitutionStructureInput,
  type TransferOwnership,
  type UpdateInstitutionProfile,
  type WizardDraftSave,
  type WizardStep1Submit,
} from '@slotly/contracts';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import { CurrentPrincipal, RequireRole } from '../../../../auth/presentation/http/decorators/decorators.js';
import { TenancyService } from '../../../application/services/tenancy.service.js';

@Controller()
export class TenancyController {
  constructor(@Inject(TenancyService) private readonly tenancy: TenancyService) {}

  private requireInst(principal: AuthPrincipal): string {
    if (!principal.institutionId) {
      throw new ForbiddenException({ code: 'TENANT_FORBIDDEN', message: 'No active institution' });
    }
    return principal.institutionId;
  }

  @RequireRole('DESIGNER')
  @Get('setup/wizard')
  getWizard(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.tenancy.getWizardState(this.requireInst(principal), principal);
  }

  @RequireRole('DESIGNER')
  @Get('setup/wizard/check-short-code')
  checkShortCode(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query('code') code = '',
  ) {
    return this.tenancy.checkShortCodeAvailability(this.requireInst(principal), code);
  }

  @RequireRole('DESIGNER')
  @Patch('setup/wizard/draft')
  @HttpCode(200)
  saveDraft(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(WizardDraftSaveSchema))
    body: WizardDraftSave,
  ) {
    return this.tenancy.saveWizardDraft(principal, this.requireInst(principal), body);
  }

  @RequireRole('DESIGNER')
  @Post('setup/wizard/step-1')
  @HttpCode(200)
  saveStep1(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(WizardStep1SubmitSchema))
    body: WizardStep1Submit,
  ) {
    return this.tenancy.saveWizardStep1(principal, this.requireInst(principal), body);
  }

  @RequireRole('DESIGNER')
  @Post('setup/wizard/step-2')
  @HttpCode(200)
  saveStep2(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(InstitutionStructureInputSchema))
    body: InstitutionStructureInput,
  ) {
    return this.tenancy.saveWizardStep2(principal, this.requireInst(principal), body);
  }

  @RequireRole('DESIGNER')
  @Post('setup/wizard/step-3')
  @HttpCode(200)
  completeStep3(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.tenancy.completeWizardStep3(this.requireInst(principal), principal);
  }

  @RequireRole('DESIGNER')
  @Post('setup/wizard/step-4')
  @HttpCode(200)
  completeStep4(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(FirstProjectStubInputSchema))
    body: FirstProjectStubInput,
  ) {
    return this.tenancy.completeWizardStep4(principal, this.requireInst(principal), body);
  }

  @RequireRole('DESIGNER')
  @Get('institution/settings')
  getSettings(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.tenancy.getInstitution(this.requireInst(principal));
  }

  @RequireRole('DESIGNER')
  @Patch('institution/settings')
  updateSettings(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(UpdateInstitutionProfileSchema))
    body: UpdateInstitutionProfile,
  ) {
    return this.tenancy.updateProfile(principal, this.requireInst(principal), body);
  }

  @RequireRole('DESIGNER')
  @Post('institution/ownership/transfer')
  @HttpCode(200)
  transferOwnership(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(TransferOwnershipSchema))
    body: TransferOwnership,
  ) {
    return this.tenancy.transferOwnership(
      principal,
      this.requireInst(principal),
      body.newOwnerUserId,
    );
  }

  @RequireRole('DESIGNER')
  @Post('institution/backup')
  @HttpCode(200)
  exportBackup(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.tenancy.exportBackup(principal, this.requireInst(principal));
  }

  @RequireRole('DESIGNER')
  @Post('institution/delete')
  @HttpCode(200)
  deleteInstitution(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body(new ZodValidationPipe(DeleteInstitutionSchema))
    body: DeleteInstitution,
  ) {
    return this.tenancy.softDeleteInstitution(
      principal,
      this.requireInst(principal),
      body.confirmName,
    );
  }

  @RequireRole('DESIGNER', 'SUPER_ADMIN')
  @Post('institution/restore')
  @HttpCode(200)
  restoreInstitution(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.tenancy.restoreInstitution(this.requireInst(principal));
  }
}
