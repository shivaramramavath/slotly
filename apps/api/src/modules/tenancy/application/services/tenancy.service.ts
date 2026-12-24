import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  normalizePhoneNumber,
  suggestShortCode,
  type FirstProjectStubInput,
  type InstitutionStructureInput,
  type SetupProgress,
  type UpdateInstitutionProfile,
  type WizardDraftSave,
  type WizardStep1Submit,
} from '@slotly/contracts';
import type { IAuditLog } from '../../../../shared/application/interfaces/audit-log.port.js';
import type { IClock } from '../../../../shared/application/interfaces/clock.port.js';
import type { IJobQueue } from '../../../../shared/application/interfaces/job-queue.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import type { IUnitOfWork } from '../../../../shared/application/interfaces/unit-of-work.port.js';
import type { AuthPrincipal } from '../../../auth/index.js';
import {
  AUTH_TOKENS,
  type IInstitutionRepository,
  type ILiveRevocation,
  type IMembershipRepository,
} from '../../../auth/index.js';
import { StructureService } from '../../../structure/application/services/structure.service.js';
import type { InstitutionEntity } from '../../domain/entities.js';
import type { IFirstProjectCreator } from '../../application/interfaces/tenancy.ports.js';
import { TENANCY_TOKENS } from '../../tenancy.tokens.js';
import { TenancyLifecycleService } from '../use-cases/tenancy-lifecycle/tenancy-lifecycle.service.js';

const DEFAULT_PROGRESS: SetupProgress = {
  profile: 'IN_PROGRESS',
  structure: 'NOT_STARTED',
  resources: 'NOT_STARTED',
  firstProject: 'NOT_STARTED',
  completedAt: null,
  dismissed: false,
};

@Injectable()
export class TenancyService {
  constructor(
    @Inject(AUTH_TOKENS.INSTITUTION_REPO) private readonly institutions: IInstitutionRepository,
    @Inject(AUTH_TOKENS.MEMBERSHIP_REPO) private readonly memberships: IMembershipRepository,
    @Inject(AUTH_TOKENS.REVOCATION) private readonly revocation: ILiveRevocation,
    @Inject(CORE_TOKENS.UOW) private readonly uow: IUnitOfWork,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(CORE_TOKENS.JOB_QUEUE) private readonly jobQueue: IJobQueue,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
    @Inject(TENANCY_TOKENS.FIRST_PROJECT_CREATOR)
    private readonly projectCreator: IFirstProjectCreator,
    @Inject(StructureService) private readonly structureService: StructureService,
    @Inject(TenancyLifecycleService) private readonly lifecycle: TenancyLifecycleService,
  ) {}

  async getInstitution(institutionId: string): Promise<InstitutionEntity> {
    const inst = await this.institutions.findById(institutionId);
    if (!inst) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Institution not found' });
    }
    return inst;
  }

  private assertWizardOwner(inst: InstitutionEntity, principal?: AuthPrincipal): void {
    if (principal && inst.ownerUserId && inst.ownerUserId !== principal.userId) {
      throw new ForbiddenException({
        code: 'WIZARD_OWNER_ONLY',
        message: 'Only the institution owner can access the setup wizard',
      });
    }
  }

  async getWizardState(institutionId: string, principal?: AuthPrincipal) {
    const inst = await this.getInstitution(institutionId);
    this.assertWizardOwner(inst, principal);
    const effectiveType = inst.type ?? 'College';
    const structure = await this.structureService.getOrCreate(institutionId, effectiveType);
    const normalizedInst: InstitutionEntity = {
      ...inst,
      type: effectiveType,
      shortCode: inst.shortCode || suggestShortCode(inst.name),
    };
    return {
      institution: normalizedInst,
      structure,
      progress: inst.setupProgress ?? DEFAULT_PROGRESS,
      version: inst.v,
    };
  }

  async checkShortCodeAvailability(institutionId: string, code: string) {
    const normalized = code.trim().toUpperCase();
    if (normalized.length < 2) {
      return { available: false, normalized };
    }
    const existing = await this.institutions.findByShortCode(normalized, institutionId);
    return { available: !existing, normalized };
  }

  async saveWizardDraft(
    principal: AuthPrincipal,
    institutionId: string,
    input: WizardDraftSave,
  ) {
    const inst = await this.getInstitution(institutionId);
    this.assertWizardOwner(inst, principal);
    if (input.expectedVersion !== undefined && inst.v !== input.expectedVersion) {
      throw new ConflictException({
        code: 'REVISION_CONFLICT',
        message: 'Setup was updated in another tab. Refresh to load the latest draft.',
        details: { serverVersion: inst.v },
      });
    }
    const current = inst.setupProgress ?? DEFAULT_PROGRESS;
    const prevDraft = (current.draft ?? {}) as Record<string, unknown>;
    const nextDraft: Record<string, unknown> = {
      ...prevDraft,
      ...(input.step1 ? { step1: { ...(prevDraft['step1'] as Record<string, unknown> | undefined), ...input.step1 } } : {}),
      ...(input.step4 ? { step4: { ...(prevDraft['step4'] as Record<string, unknown> | undefined), ...input.step4 } } : {}),
    };
    const nextProgress: SetupProgress = {
      ...current,
      currentStep: input.currentStep ?? current.currentStep ?? 1,
      draft: nextDraft,
      updatedAt: this.clock.now().toISOString(),
    };
    if (input.expectedVersion !== undefined) {
      const ok = await this.institutions.updateFieldsWithVersion(
        institutionId,
        input.expectedVersion,
        { setupProgress: nextProgress },
      );
      if (!ok) {
        throw new ConflictException({
          code: 'REVISION_CONFLICT',
          message: 'Setup was updated in another tab. Refresh to load the latest draft.',
        });
      }
      return { progress: nextProgress, version: input.expectedVersion + 1 };
    }
    await this.institutions.updateFields(institutionId, { setupProgress: nextProgress });
    return { progress: nextProgress, version: inst.v + 1 };
  }

  async saveWizardStep1(
    principal: AuthPrincipal,
    institutionId: string,
    profile: WizardStep1Submit,
  ) {
    const inst = await this.getInstitution(institutionId);
    this.assertWizardOwner(inst, principal);
    if (profile.expectedVersion !== undefined && inst.v !== profile.expectedVersion) {
      throw new ConflictException({
        code: 'REVISION_CONFLICT',
        message: 'Setup was updated in another tab. Refresh to load the latest version.',
        details: { serverVersion: inst.v },
      });
    }
    const normalizedShortCode = profile.shortCode.trim().toUpperCase();
    const conflict = await this.institutions.findByShortCode(normalizedShortCode, institutionId);
    if (conflict) {
      throw new ConflictException({
        code: 'SHORT_CODE_TAKEN',
        message: 'This short code is already used by another institution.',
        details: {
          fieldErrors: {
            shortCode: ['This short code is already used by another institution.'],
          },
        },
      });
    }

    const { expectedVersion, ...profileFields } = profile;
    const normalizedPhone = normalizePhoneNumber(profileFields.contactPhone);
    const current = inst.setupProgress ?? DEFAULT_PROGRESS;
    const prevDraft = (current.draft ?? {}) as Record<string, unknown>;
    const nextDraft = { ...prevDraft };
    delete nextDraft['step1'];

    const nextProgress: SetupProgress = {
      ...current,
      profile: 'DONE',
      structure: current.structure === 'NOT_STARTED' ? 'IN_PROGRESS' : current.structure,
      currentStep: current.structure === 'DONE' ? (current.currentStep ?? 2) : 2,
      draft: nextDraft,
      updatedAt: this.clock.now().toISOString(),
    };

    const patch: Partial<InstitutionEntity> = {
      ...profileFields,
      shortCode: normalizedShortCode,
      contactPhone: normalizedPhone,
      setupProgress: nextProgress,
    };

    if (expectedVersion !== undefined) {
      const ok = await this.institutions.updateFieldsWithVersion(institutionId, expectedVersion, patch);
      if (!ok) {
        throw new ConflictException({
          code: 'REVISION_CONFLICT',
          message: 'Setup was updated in another tab. Refresh to load the latest version.',
        });
      }
    } else {
      await this.institutions.updateFields(institutionId, patch);
    }

    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'WIZARD_STEP1_SAVED',
      targetType: 'Institution',
      targetId: institutionId,
    });
    const updated = await this.getInstitution(institutionId);
    return { progress: nextProgress, version: updated.v, institution: updated };
  }

  async saveWizardStep2(
    principal: AuthPrincipal,
    institutionId: string,
    input: InstitutionStructureInput,
  ) {
    const inst = await this.getInstitution(institutionId);
    this.assertWizardOwner(inst, principal);
    const res = await this.structureService.updateStructure(principal, institutionId, input);
    const current = inst.setupProgress ?? DEFAULT_PROGRESS;
    const nextProgress: SetupProgress = {
      ...current,
      structure: 'DONE',
      resources: current.resources === 'NOT_STARTED' ? 'IN_PROGRESS' : current.resources,
      currentStep: 3,
      updatedAt: this.clock.now().toISOString(),
    };
    await this.institutions.updateFields(institutionId, { setupProgress: nextProgress });
    return { ...res, progress: nextProgress };
  }

  async completeWizardStep3(institutionId: string, principal?: AuthPrincipal) {
    const inst = await this.getInstitution(institutionId);
    this.assertWizardOwner(inst, principal);
    const current = inst.setupProgress ?? DEFAULT_PROGRESS;
    const nextProgress: SetupProgress = {
      ...current,
      resources: 'DONE',
      firstProject:
        current.firstProject === 'NOT_STARTED' ? 'IN_PROGRESS' : current.firstProject,
      currentStep: 4,
      updatedAt: this.clock.now().toISOString(),
    };
    await this.institutions.updateFields(institutionId, { setupProgress: nextProgress });
    return { progress: nextProgress };
  }

  async completeWizardStep4(
    principal: AuthPrincipal,
    institutionId: string,
    input: FirstProjectStubInput,
  ) {
    const inst = await this.getInstitution(institutionId);
    this.assertWizardOwner(inst, principal);
    const created = await this.projectCreator.createDraftProject(
      institutionId,
      principal.userId,
      input,
    );
    const current = inst.setupProgress ?? DEFAULT_PROGRESS;
    const nextProgress: SetupProgress = {
      ...current,
      firstProject: 'DONE',
      currentStep: 4,
      completedAt: this.clock.now().toISOString(),
      updatedAt: this.clock.now().toISOString(),
    };
    await this.institutions.updateFields(institutionId, { setupProgress: nextProgress });
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'SETUP_COMPLETED',
      targetType: 'Institution',
      targetId: institutionId,
    });
    return { project: created, progress: nextProgress };
  }

  async updateProfile(
    principal: AuthPrincipal,
    institutionId: string,
    profile: UpdateInstitutionProfile,
  ) {
    await this.getInstitution(institutionId);
    await this.institutions.updateFields(institutionId, profile);
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'INSTITUTION_PROFILE_UPDATED',
      targetType: 'Institution',
      targetId: institutionId,
    });
    return this.getInstitution(institutionId);
  }

  async transferOwnership(
    principal: AuthPrincipal,
    institutionId: string,
    newOwnerUserId: string,
  ) {
    const inst = await this.getInstitution(institutionId);
    if (inst.ownerUserId !== principal.userId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only the current owner can transfer ownership',
      });
    }
    const targetMem = await this.memberships.findByUserAndInstitution(
      institutionId,
      newOwnerUserId,
    );
    if (!targetMem || targetMem.role !== 'DESIGNER' || targetMem.status !== 'ACTIVE') {
      throw new BadRequestException({
        code: 'VALIDATION_FAILED',
        message: 'New owner must be an active Designer in this institution',
      });
    }

    await this.uow.runInTransaction(async () => {
      await this.institutions.updateFields(institutionId, {
        ownerUserId: newOwnerUserId,
      });
      await this.audit.record({
        institutionId,
        actorId: principal.userId,
        actorRole: 'DESIGNER',
        action: 'OWNERSHIP_TRANSFERRED',
        targetType: 'Institution',
        targetId: institutionId,
        metadata: { fromUserId: principal.userId, toUserId: newOwnerUserId },
      });
    });

    return { ok: true, ownerUserId: newOwnerUserId };
  }

  async exportBackup(principal: AuthPrincipal, institutionId: string) {
    const jobId = await this.jobQueue.enqueue('institution-export', 'backup', {
      institutionId,
      requestedBy: principal.userId,
    });
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'INSTITUTION_BACKUP_REQUESTED',
      targetType: 'Institution',
      targetId: institutionId,
      metadata: { jobId },
    });
    return { jobId, status: 'queued' };
  }

  softDeleteInstitution(
    principal: AuthPrincipal,
    institutionId: string,
    confirmName: string,
  ) {
    return this.lifecycle.softDeleteInstitution(principal, institutionId, confirmName);
  }

  restoreInstitution(institutionId: string) {
    return this.lifecycle.restoreInstitution(institutionId);
  }
}
