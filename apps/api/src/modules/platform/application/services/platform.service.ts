import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  sanitizeCsvCell,
  type CreateSupportCaseInput,
  type GrantSupportAccessInput,
  type PlatformInstitutionStatusActionInput,
  type ReviewTemplateInput,
} from '@slotly/contracts';
import type { IAuditLog } from '../../../../shared/application/interfaces/audit-log.port.js';
import type { IClock } from '../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../shared/application/interfaces/id-generator.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import { AUTH_TOKENS, type ILiveRevocation } from '../../../auth/index.js';
import { PLATFORM_TOKENS, type IPlatformStore } from '../interfaces/platform.ports.js';

@Injectable()
export class PlatformService {
  constructor(
    @Inject(PLATFORM_TOKENS.STORE) private readonly store: IPlatformStore,
    @Inject(AUTH_TOKENS.REVOCATION) private readonly revocation: ILiveRevocation,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(CORE_TOKENS.ID_GEN) private readonly idGen: IIdGenerator,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
  ) {}

  getOverview() {
    return this.store.getOverviewStats();
  }

  listInstitutions(status?: string, search?: string) {
    return this.store.listInstitutions(status, search);
  }

  async changeInstitutionStatus(
    actorId: string,
    institutionId: string,
    input: PlatformInstitutionStatusActionInput,
  ) {
    const nextStatus =
      input.action === 'SUSPEND'
        ? 'SUSPENDED'
        : input.action === 'DEACTIVATE'
          ? 'DEACTIVATED'
          : 'ACTIVE';

    await this.store.updateInstitutionStatus(institutionId, nextStatus);

    if (nextStatus === 'SUSPENDED' || nextStatus === 'DEACTIVATED') {
      const userIds = await this.store.listInstitutionUserIds(institutionId);
      for (const uid of userIds) {
        await this.revocation.revokeUserAccess(uid, input.reason);
      }
    }

    await this.audit.record({
      institutionId: null,
      actorId,
      actorRole: 'SUPER_ADMIN',
      action: `platform.institution_${input.action.toLowerCase()}`,
      targetType: 'Institution',
      targetId: institutionId,
      metadata: { reason: input.reason, status: nextStatus },
    });

    return { institutionId, status: nextStatus };
  }

  getUsage() {
    return this.store.getUsageAndActivity();
  }

  getAuditLog(search?: string) {
    return this.store.listPlatformAuditLog(search);
  }

  async exportAuditCsv(search?: string): Promise<string> {
    const rows = await this.store.listPlatformAuditLog(search);
    const lines = ['Time,Actor,Role,Action,TargetType,TargetId'];
    for (const r of rows) {
      lines.push(
        [
          new Date(r.createdAt).toISOString(),
          r.actorId,
          r.actorRole,
          r.action,
          r.targetType,
          r.targetId,
        ]
          .map(sanitizeCsvCell)
          .join(','),
      );
    }
    return lines.join('\n');
  }

  listTemplates() {
    return this.store.listTemplates();
  }

  async reviewTemplate(actorId: string, templateId: string, input: ReviewTemplateInput) {
    await this.store.reviewTemplate(templateId, input);
    await this.audit.record({
      institutionId: null,
      actorId,
      actorRole: 'SUPER_ADMIN',
      action: `platform.template_${input.decision}`,
      targetType: 'Template',
      targetId: templateId,
      metadata: { reason: input.reason },
    });
    return { ok: true };
  }

  listSupportCases() {
    return this.store.listSupportCases();
  }

  async createSupportCase(actorId: string, input: CreateSupportCaseInput) {
    const insts = await this.store.listInstitutions();
    const inst = insts.find((i) => i._id === input.institutionId);
    const c = await this.store.createSupportCase({
      _id: this.idGen.nextId(),
      institutionId: input.institutionId,
      institutionName: inst?.name ?? input.institutionId,
      subject: input.subject,
      description: input.description,
      status: 'OPEN',
      openedBy: actorId,
      createdAt: this.clock.now(),
    });
    await this.audit.record({
      institutionId: null,
      actorId,
      actorRole: 'SUPER_ADMIN',
      action: 'platform.support_case_opened',
      targetType: 'SupportCase',
      targetId: c._id,
      metadata: { institutionId: input.institutionId },
    });
    return c;
  }

  async grantSupportAccess(
    institutionId: string,
    actorId: string,
    input: GrantSupportAccessInput,
  ) {
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + input.durationHours * 3600 * 1000);
    const grant = await this.store.createSupportGrant({
      _id: this.idGen.nextId(),
      institutionId,
      grantedBy: actorId,
      reason: input.reason,
      durationHours: input.durationHours,
      expiresAt,
      revokedAt: null,
      createdAt: now,
    });
    await this.audit.record({
      institutionId,
      actorId,
      actorRole: 'DESIGNER',
      action: 'support.access_granted',
      targetType: 'SupportAccessGrant',
      targetId: grant._id,
      metadata: { durationHours: input.durationHours, expiresAt: expiresAt.toISOString() },
    });
    return grant;
  }

  async revokeSupportAccess(institutionId: string, actorId: string, grantId: string) {
    await this.store.revokeSupportGrant(institutionId, grantId, this.clock.now());
    await this.audit.record({
      institutionId,
      actorId,
      actorRole: 'DESIGNER',
      action: 'support.access_revoked',
      targetType: 'SupportAccessGrant',
      targetId: grantId,
    });
    return { ok: true };
  }

  listSupportGrants(institutionId?: string) {
    return this.store.listSupportGrants(institutionId);
  }

  async inspectWithGrant(actorId: string, grantId: string) {
    const grant = await this.store.findGrantById(grantId);
    if (!grant) throw new ForbiddenException('Support access grant not found.');
    const now = this.clock.now();
    if (grant.revokedAt || grant.expiresAt <= now) {
      throw new ForbiddenException('Support access grant has expired or been revoked.');
    }
    const data = await this.store.inspectInstitutionReadOnly(grant.institutionId);
    await this.audit.record({
      institutionId: grant.institutionId,
      actorId,
      actorRole: 'SUPER_ADMIN',
      action: 'support.grant_inspected',
      targetType: 'Institution',
      targetId: grant.institutionId,
      metadata: { grantId },
    });
    return { grant, ...data };
  }

  exportCompliance(institutionId: string) {
    return this.store.exportInstitutionCompliance(institutionId);
  }

  async anonymiseStudent(institutionId: string, actorId: string, userId: string) {
    const res = await this.store.anonymiseStudent(institutionId, userId);
    if (!res.ok) throw new NotFoundException('Student membership not found');
    await this.revocation.revokeUserAccess(userId, 'Student data anonymised');
    await this.audit.record({
      institutionId,
      actorId,
      actorRole: 'DESIGNER',
      action: 'compliance.student_anonymised',
      targetType: 'User',
      targetId: userId,
    });
    return res;
  }
}
