import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  FirstProjectStubInput,
  InstitutionStructureInput,
  SetupProgress,
  UpdateInstitutionProfile,
} from '@slotly/contracts';
import type { IAuditLog } from '../../../shared/domain/ports/audit-log.port.js';
import type { IClock } from '../../../shared/domain/ports/clock.port.js';
import type { IJobQueue } from '../../../shared/domain/ports/job-queue.port.js';
import { CORE_TOKENS } from '../../../shared/domain/ports/tokens.js';
import type { IUnitOfWork } from '../../../shared/domain/ports/unit-of-work.port.js';
import type { AuthPrincipal } from '../../auth/domain/entities.js';
import {
  AUTH_TOKENS,
  type IInstitutionRepository,
  type ILiveRevocation,
  type IMembershipRepository,
} from '../../auth/domain/ports.js';
import { StructureService } from '../../structure/application/structure.service.js';
import type { InstitutionEntity } from '../domain/entities.js';
import { TENANCY_TOKENS, type IFirstProjectCreator } from '../domain/ports.js';
import { TenancyLifecycleService } from './tenancy-lifecycle.service.js';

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

  async getWizardState(institutionId: string) {
    const inst = await this.getInstitution(institutionId);
    const structure = await this.structureService.getOrCreate(institutionId, inst.type);
    return {
      institution: inst,
      structure,
      progress: inst.setupProgress ?? DEFAULT_PROGRESS,
    };
  }

  async saveWizardStep1(
    principal: AuthPrincipal,
    institutionId: string,
    profile: UpdateInstitutionProfile,
  ) {
    const inst = await this.getInstitution(institutionId);
    const current = inst.setupProgress ?? DEFAULT_PROGRESS;
    const nextProgress: SetupProgress = {
      ...current,
      profile: 'DONE',
      structure: current.structure === 'NOT_STARTED' ? 'IN_PROGRESS' : current.structure,
    };
    await this.institutions.updateFields(institutionId, {
      ...profile,
      setupProgress: nextProgress,
    });
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'WIZARD_STEP1_SAVED',
      targetType: 'Institution',
      targetId: institutionId,
    });
    return { progress: nextProgress };
  }

  async saveWizardStep2(
    principal: AuthPrincipal,
    institutionId: string,
    input: InstitutionStructureInput,
  ) {
    const res = await this.structureService.updateStructure(principal, institutionId, input);
    const inst = await this.getInstitution(institutionId);
    const current = inst.setupProgress ?? DEFAULT_PROGRESS;
    const nextProgress: SetupProgress = {
      ...current,
      structure: 'DONE',
      resources: current.resources === 'NOT_STARTED' ? 'IN_PROGRESS' : current.resources,
    };
    await this.institutions.updateFields(institutionId, { setupProgress: nextProgress });
    return { ...res, progress: nextProgress };
  }

  async completeWizardStep3(institutionId: string) {
    const inst = await this.getInstitution(institutionId);
    const current = inst.setupProgress ?? DEFAULT_PROGRESS;
    const nextProgress: SetupProgress = {
      ...current,
      resources: 'DONE',
      firstProject:
        current.firstProject === 'NOT_STARTED' ? 'IN_PROGRESS' : current.firstProject,
    };
    await this.institutions.updateFields(institutionId, { setupProgress: nextProgress });
    return { progress: nextProgress };
  }

  async completeWizardStep4(
    principal: AuthPrincipal,
    institutionId: string,
    input: FirstProjectStubInput,
  ) {
    const created = await this.projectCreator.createDraftProject(
      institutionId,
      principal.userId,
      input,
    );
    const inst = await this.getInstitution(institutionId);
    const current = inst.setupProgress ?? DEFAULT_PROGRESS;
    const nextProgress: SetupProgress = {
      ...current,
      firstProject: 'DONE',
      completedAt: this.clock.now().toISOString(),
    };
    await this.institutions.updateFields(institutionId, { setupProgress: nextProgress });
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
