import { Inject, Injectable } from '@nestjs/common';
import {
  DomainForbiddenError,
  DomainNotFoundError,
  DomainValidationError,
} from '../../../../../shared/domain/exceptions/domain.error.js';
import type { IAuditLog } from '../../../../../shared/application/interfaces/audit-log.port.js';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import { CORE_TOKENS } from '../../../../../shared/application/interfaces/tokens.js';
import type { AuthPrincipal } from '../../../../auth/index.js';
import {
  AUTH_TOKENS,
  type IInstitutionRepository,
  type ILiveRevocation,
} from '../../../../auth/index.js';

@Injectable()
export class TenancyLifecycleService {
  constructor(
    @Inject(AUTH_TOKENS.INSTITUTION_REPO) private readonly institutions: IInstitutionRepository,
    @Inject(AUTH_TOKENS.REVOCATION) private readonly revocation: ILiveRevocation,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
  ) {}

  async softDeleteInstitution(
    principal: AuthPrincipal,
    institutionId: string,
    confirmName: string,
  ) {
    const inst = await this.institutions.findById(institutionId);
    if (!inst) {
      throw new DomainNotFoundError('Institution not found');
    }
    if (inst.ownerUserId !== principal.userId) {
      throw new DomainForbiddenError('Only the institution owner can delete the institution');
    }
    if (inst.name.trim() !== confirmName.trim()) {
      throw new DomainValidationError('Institution name confirmation does not match');
    }

    const now = this.clock.now();
    const graceUntil = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    await this.institutions.updateFields(institutionId, {
      status: 'DEACTIVATED',
      deleteGraceUntil: graceUntil,
      deletedAt: now,
    });

    const allMembers = await this.institutions.findMembershipsByInstitution(institutionId);
    await Promise.all(
      allMembers.map((m) => this.revocation.revokeUserAccess(m.userId, 'institution_deleted')),
    );

    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: 'DESIGNER',
      action: 'INSTITUTION_SOFT_DELETED',
      targetType: 'Institution',
      targetId: institutionId,
      metadata: { deleteGraceUntil: graceUntil.toISOString() },
    });

    return { ok: true, deleteGraceUntil: graceUntil.toISOString() };
  }

  async restoreInstitution(institutionId: string) {
    const inst = await this.institutions.findById(institutionId, true);
    if (!inst) {
      throw new DomainNotFoundError('Institution not found');
    }
    if (!inst.deleteGraceUntil || inst.deleteGraceUntil <= this.clock.now()) {
      throw new DomainValidationError('14-day restore grace period has expired');
    }
    await this.institutions.updateFields(institutionId, {
      status: 'ACTIVE',
      deletedAt: null,
      deleteGraceUntil: null,
    });
    return { ok: true };
  }
}
