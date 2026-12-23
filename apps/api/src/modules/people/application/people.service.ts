import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AddPersonRequest, PeopleListQuery, Role } from '@slotly/contracts';
import { AppConfigService } from '../../../config/config.service.js';
import type { IAuditLog } from '../../../shared/application/interfaces/audit-log.port.js';
import type { IClock } from '../../../shared/application/interfaces/clock.port.js';
import type { IOutbox } from '../../../shared/application/interfaces/outbox.port.js';
import { CORE_TOKENS } from '../../../shared/application/interfaces/tokens.js';
import type { AuthPrincipal } from '../../auth/domain/entities.js';
import {
  AUTH_TOKENS,
  type IInstitutionRepository,
  type ILiveRevocation,
  type IUserRepository,
} from '../../auth/domain/ports.js';
import { generateOpaqueToken, hashToken } from '../../auth/domain/tokens.js';
import { PEOPLE_TOKENS, type IPeopleRepository } from '../domain/ports.js';

@Injectable()
export class PeopleService {
  constructor(
    @Inject(PEOPLE_TOKENS.PEOPLE_REPO) private readonly people: IPeopleRepository,
    @Inject(AUTH_TOKENS.USER_REPO) private readonly users: IUserRepository,
    @Inject(AUTH_TOKENS.INSTITUTION_REPO) private readonly institutions: IInstitutionRepository,
    @Inject(AUTH_TOKENS.REVOCATION) private readonly revocation: ILiveRevocation,
    @Inject(CORE_TOKENS.OUTBOX) private readonly outbox: IOutbox,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  listPeople(institutionId: string, query: PeopleListQuery) {
    return this.people.listPeople(institutionId, query);
  }

  async invitePerson(principal: AuthPrincipal, institutionId: string, dto: AddPersonRequest) {
    const inst = await this.institutions.findById(institutionId);
    const inviter = await this.users.findById(principal.userId);
    const rawToken = generateOpaqueToken(32);
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + dto.expiryDays * 24 * 60 * 60 * 1000);

    const inv = await this.people.createInvitation(institutionId, {
      email: dto.email.toLowerCase(),
      fullName: dto.fullName,
      role: dto.role,
      tokenHash: hashToken(rawToken),
      invitedByUserId: principal.userId,
      invitedByName: inviter?.fullName ?? principal.email,
      status: 'PENDING',
      expiresAt,
    });

    await this.outbox.enqueue(
      'email.send',
      {
        templateKey: 'invitation',
        to: inv.email,
        invitationId: inv._id,
        params: {
          institutionName: inst?.name ?? 'Slotly Institution',
          invitedByName: inv.invitedByName,
          roleLabel: dto.role,
          acceptUrl: `${this.config.app.baseUrl}/invitations/${rawToken}`,
          expiresDays: dto.expiryDays,
        },
      },
      institutionId,
    );

    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'PERSON_INVITED',
      targetType: 'Invitation',
      targetId: inv._id,
      metadata: { email: inv.email, role: inv.role },
    });

    return { invitationId: inv._id, status: inv.status };
  }

  async resendInvitation(principal: AuthPrincipal, institutionId: string, invitationId: string) {
    const inst = await this.institutions.findById(institutionId);
    const rawToken = generateOpaqueToken(32);
    const expiresAt = new Date(
      this.clock.now().getTime() + this.config.auth.invitationTtlDays * 24 * 60 * 60 * 1000,
    );

    const updated = await this.people.rotateInvitationToken(
      institutionId,
      invitationId,
      hashToken(rawToken),
      expiresAt,
    );
    if (!updated) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Invitation not found' });
    }

    await this.outbox.enqueue(
      'email.send',
      {
        templateKey: 'invitation',
        to: updated.email,
        invitationId: updated._id,
        params: {
          institutionName: inst?.name ?? 'Slotly Institution',
          invitedByName: updated.invitedByName,
          roleLabel: updated.role,
          acceptUrl: `${this.config.app.baseUrl}/invitations/${rawToken}`,
          expiresDays: 7,
        },
      },
      institutionId,
    );

    return { ok: true };
  }

  async revokeInvitation(principal: AuthPrincipal, institutionId: string, invitationId: string) {
    const ok = await this.people.revokeInvitation(institutionId, invitationId);
    if (!ok) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pending invitation not found' });
    }
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'INVITATION_REVOKED',
      targetType: 'Invitation',
      targetId: invitationId,
    });
    return { ok: true };
  }

  private async assertNotLastDesigner(
    institutionId: string,
    targetRole: Exclude<Role, 'SUPER_ADMIN'>,
  ) {
    if (targetRole !== 'DESIGNER') return;
    const count = await this.people.countActiveDesigners(institutionId);
    if (count <= 1) {
      throw new ForbiddenException({
        code: 'LAST_DESIGNER_FORBIDDEN',
        message: 'You cannot remove or suspend the last Designer.',
      });
    }
  }

  async suspendMember(principal: AuthPrincipal, institutionId: string, membershipId: string) {
    const mem = await this.people.findMembershipById(institutionId, membershipId);
    if (!mem) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Member not found' });
    if (mem.isOwner) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'The owner must transfer ownership before leaving or being suspended.',
      });
    }
    await this.assertNotLastDesigner(institutionId, mem.role);
    await this.people.updateMembershipStatus(institutionId, membershipId, 'SUSPENDED');
    await this.revocation.revokeUserAccess(mem.userId, 'membership_suspended');
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'MEMBER_SUSPENDED',
      targetType: 'Membership',
      targetId: membershipId,
    });
    return { ok: true };
  }

  async reactivateMember(principal: AuthPrincipal, institutionId: string, membershipId: string) {
    const ok = await this.people.updateMembershipStatus(institutionId, membershipId, 'ACTIVE');
    if (!ok) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Member not found' });
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'MEMBER_REACTIVATED',
      targetType: 'Membership',
      targetId: membershipId,
    });
    return { ok: true };
  }

  async changeMemberRole(
    principal: AuthPrincipal,
    institutionId: string,
    membershipId: string,
    nextRole: Exclude<Role, 'SUPER_ADMIN'>,
  ) {
    const mem = await this.people.findMembershipById(institutionId, membershipId);
    if (!mem) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Member not found' });
    if (mem.userId === principal.userId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Designers cannot change their own role.',
      });
    }
    if (mem.role === 'DESIGNER' && nextRole !== 'DESIGNER') {
      await this.assertNotLastDesigner(institutionId, mem.role);
    }
    await this.people.updateMembershipRole(institutionId, membershipId, nextRole);
    await this.revocation.revokeUserAccess(mem.userId, 'role_changed');
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'MEMBER_ROLE_CHANGED',
      targetType: 'Membership',
      targetId: membershipId,
      metadata: { fromRole: mem.role, toRole: nextRole },
    });
    return { ok: true };
  }

  async removeMember(principal: AuthPrincipal, institutionId: string, membershipId: string) {
    const mem = await this.people.findMembershipById(institutionId, membershipId);
    if (!mem) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Member not found' });
    if (mem.isOwner) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'The owner must transfer ownership before leaving the institution.',
      });
    }
    await this.assertNotLastDesigner(institutionId, mem.role);
    await this.people.softDeleteMembership(institutionId, membershipId);
    await this.revocation.revokeUserAccess(mem.userId, 'membership_removed');
    await this.audit.record({
      institutionId,
      actorId: principal.userId,
      actorRole: principal.role ?? 'DESIGNER',
      action: 'MEMBER_REMOVED',
      targetType: 'Membership',
      targetId: membershipId,
    });
    return { ok: true };
  }
}
