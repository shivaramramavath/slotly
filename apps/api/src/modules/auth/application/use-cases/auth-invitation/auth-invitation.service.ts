import { Inject, Injectable } from '@nestjs/common';
import type { AcceptInvitationRequest, InvitationInspectState, Role } from '@slotly/contracts';
import { DomainValidationError } from '../../../../../shared/domain/exceptions/domain.error.js';
import type { IAuditLog } from '../../../../../shared/application/interfaces/audit-log.port.js';
import { CORE_TOKENS } from '../../../../../shared/application/interfaces/tokens.js';
import { DEFAULT_NOTIFICATION_PREFS } from '../../../domain/entities.js';
import {
  AUTH_TOKENS,
  type IInstitutionRepository,
  type IInvitationRepository,
  type IMembershipRepository,
  type IUserRepository,
} from '../../interfaces/auth.ports.js';
import { hashPassword } from '../../../auth.tokens.js';
import { AuthTokenService, type AuthTokenBundle } from '../auth-token/auth-token.service.js';

@Injectable()
export class AuthInvitationService {
  constructor(
    @Inject(AUTH_TOKENS.USER_REPO) private readonly users: IUserRepository,
    @Inject(AUTH_TOKENS.INSTITUTION_REPO) private readonly institutions: IInstitutionRepository,
    @Inject(AUTH_TOKENS.MEMBERSHIP_REPO) private readonly memberships: IMembershipRepository,
    @Inject(AUTH_TOKENS.INVITATION_REPO) private readonly invitations: IInvitationRepository,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(AuthTokenService) private readonly tokens: AuthTokenService,
  ) {}

  async inspectInvitation(
    rawToken: string,
    loggedInEmail?: string,
  ): Promise<{
    state: InvitationInspectState;
    invitation?: {
      institutionName: string;
      invitedByName: string;
      role: Role;
      email: string;
      expiresAt: string;
      acceptedAt?: string;
    };
  }> {
    const inv = await this.invitations.findByTokenHashPlatform(this.tokens.hashToken(rawToken));
    if (!inv) {
      return { state: 'invalid' };
    }
    const inst = await this.institutions.findById(inv.institutionId);
    const institutionName = inst?.name ?? 'Institution';
    const baseDetails = {
      institutionName,
      invitedByName: inv.invitedByName,
      role: inv.role,
      email: inv.email,
      expiresAt: inv.expiresAt.toISOString(),
    };

    if (inv.status === 'REVOKED') return { state: 'revoked', invitation: baseDetails };
    if (inv.status === 'ACCEPTED') {
      return {
        state: 'accepted',
        invitation: { ...baseDetails, acceptedAt: inv.acceptedAt?.toISOString() },
      };
    }
    if (inv.status === 'EXPIRED' || inv.expiresAt <= this.tokens.now()) {
      return { state: 'expired', invitation: baseDetails };
    }
    if (loggedInEmail && loggedInEmail.toLowerCase() !== inv.email.toLowerCase()) {
      return { state: 'email_mismatch', invitation: baseDetails };
    }
    return { state: 'valid', invitation: baseDetails };
  }

  async acceptInvitation(
    dto: AcceptInvitationRequest,
    meta: { ip: string; userAgent: string },
  ): Promise<{ tokens: AuthTokenBundle; institutionId: string; role: Role }> {
    const tokenHash = this.tokens.hashToken(dto.token);
    const inv = await this.invitations.findByTokenHashPlatform(tokenHash);
    if (!inv || inv.status !== 'PENDING' || inv.expiresAt <= this.tokens.now()) {
      throw new DomainValidationError('Invitation is no longer valid');
    }

    const now = this.tokens.now();
    let user = await this.users.findByEmail(inv.email);
    const passwordHash = dto.password ? await hashPassword(dto.password) : null;

    if (!user) {
      if (!passwordHash && !dto.googleIdToken) {
        throw new DomainValidationError('Password is required to create your account');
      }
      user = await this.users.insert({
        email: inv.email.toLowerCase(),
        fullName: dto.fullName,
        passwordHash,
        googleId: dto.googleIdToken ? `google_${inv.email}` : null,
        emailVerifiedAt: now,
        accountStatus: 'ACTIVE',
        platformRole: null,
        permVersion: 1,
        twoFactor: { enabled: false },
        locale: 'en-IN',
        timezone: 'Asia/Kolkata',
        notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
      });
    } else {
      await this.users.updateFields(user._id, {
        fullName: dto.fullName,
        emailVerifiedAt: user.emailVerifiedAt ?? now,
        accountStatus: 'ACTIVE',
        ...(passwordHash && !user.passwordHash ? { passwordHash } : {}),
      });
    }

    const existingMem = await this.memberships.findByUserAndInstitution(
      inv.institutionId,
      user._id,
    );
    if (existingMem) {
      await this.memberships.updateStatus(inv.institutionId, existingMem._id, 'ACTIVE');
    } else {
      await this.memberships.insert(inv.institutionId, {
        userId: user._id,
        role: inv.role,
        status: 'ACTIVE',
        isOwner: false,
      });
    }

    await this.invitations.markAccepted(inv.institutionId, inv._id, now);
    await this.audit.record({
      institutionId: inv.institutionId,
      actorId: user._id,
      actorRole: inv.role,
      action: 'INVITATION_ACCEPTED',
      targetType: 'Invitation',
      targetId: inv._id,
    });

    const tokens = await this.tokens.issueSessionAndTokens(user, inv.institutionId, inv.role, meta);
    return { tokens, institutionId: inv.institutionId, role: inv.role };
  }
}
