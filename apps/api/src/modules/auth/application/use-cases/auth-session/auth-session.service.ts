import { Inject, Injectable } from '@nestjs/common';
import type { MeResponse, Role } from '@slotly/contracts';
import {
  DomainForbiddenError,
  DomainNotFoundError,
  DomainUnauthorizedError,
} from '../../../../../shared/domain/exceptions/domain.error.js';
import type { AuthPrincipal } from '../../../domain/entities.js';
import {
  AUTH_TOKENS,
  type IInstitutionRepository,
  type ILiveRevocation,
  type IMembershipRepository,
  type ISessionRepository,
  type IUserRepository,
} from '../../interfaces/auth.ports.js';
import { AuthTokenService, type AuthTokenBundle } from '../auth-token/auth-token.service.js';

@Injectable()
export class AuthSessionService {
  constructor(
    @Inject(AUTH_TOKENS.USER_REPO) private readonly users: IUserRepository,
    @Inject(AUTH_TOKENS.SESSION_REPO) private readonly sessions: ISessionRepository,
    @Inject(AUTH_TOKENS.INSTITUTION_REPO) private readonly institutions: IInstitutionRepository,
    @Inject(AUTH_TOKENS.MEMBERSHIP_REPO) private readonly memberships: IMembershipRepository,
    @Inject(AUTH_TOKENS.REVOCATION) private readonly revocation: ILiveRevocation,
    @Inject(AuthTokenService) private readonly tokens: AuthTokenService,
  ) {}

  async refreshSession(
    rawRefreshToken: string,
    meta: { ip: string; userAgent: string },
  ): Promise<AuthTokenBundle> {
    const tokenHash = this.tokens.hashToken(rawRefreshToken);
    const session = await this.sessions.findByRefreshTokenHash(tokenHash);
    if (!session) {
      throw new DomainUnauthorizedError('Invalid refresh token', 'SESSION_EXPIRED');
    }

    const now = this.tokens.now();
    if (session.revokedAt !== null) {
      const graceMs = this.tokens.refreshGraceSeconds * 1000;
      const elapsedSinceRotate = now.getTime() - session.revokedAt.getTime();
      if (session.replacedBySessionId && elapsedSinceRotate >= 0 && elapsedSinceRotate <= graceMs) {
        const successor = await this.sessions.findById(session.replacedBySessionId);
        if (
          successor &&
          successor.revokedAt === null &&
          successor.expiresAt > now &&
          (!successor.absoluteExpiresAt || successor.absoluteExpiresAt > now)
        ) {
          const user = await this.users.findById(successor.userId);
          if (user) {
            let role: Role | null = user.platformRole;
            if (!role && successor.institutionId) {
              const mem = await this.memberships.findByUserAndInstitution(
                successor.institutionId,
                user._id,
              );
              role = mem?.role ?? null;
            }
            const nextBundle = await this.tokens.issueSessionAndTokens(
              user,
              successor.institutionId,
              role,
              meta,
              successor.familyId,
              {
                absoluteExpiresAt: successor.absoluteExpiresAt,
                rememberMe: successor.rememberMe,
              },
            );
            await this.sessions.markRotated(successor._id, nextBundle.sessionId, now);
            return nextBundle;
          }
        }
      }
      await this.sessions.revokeFamily(session.familyId, now);
      await this.revocation.revokeUserAccess(session.userId, 'refresh_token_reuse');
      throw new DomainUnauthorizedError(
        'Refresh token reuse detected; session family revoked',
        'REFRESH_REUSE_DETECTED',
      );
    }

    if (session.expiresAt <= now || (session.absoluteExpiresAt && session.absoluteExpiresAt <= now)) {
      throw new DomainUnauthorizedError('Refresh token expired', 'SESSION_EXPIRED');
    }

    const user = await this.users.findById(session.userId);
    if (!user) {
      throw new DomainUnauthorizedError('User not found', 'SESSION_REVOKED');
    }

    let role: Role | null = user.platformRole;
    if (!role && session.institutionId) {
      const mem = await this.memberships.findByUserAndInstitution(
        session.institutionId,
        user._id,
      );
      role = mem?.role ?? null;
    }

    const nextBundle = await this.tokens.issueSessionAndTokens(
      user,
      session.institutionId,
      role,
      meta,
      session.familyId,
      {
        absoluteExpiresAt: session.absoluteExpiresAt,
        rememberMe: session.rememberMe,
      },
    );
    await this.sessions.markRotated(session._id, nextBundle.sessionId, now);
    return nextBundle;
  }

  async logout(sessionId: string, userId: string): Promise<void> {
    await this.sessions.revokeById(sessionId, userId, this.tokens.now());
  }

  async listSessions(userId: string, currentSessionId: string) {
    const list = await this.sessions.listActiveByUser(userId);
    return list.map((s) => ({
      id: s._id,
      userAgent: s.userAgent,
      ip: s.ip,
      createdAt: s.createdAt.toISOString(),
      lastSeenAt: s.lastSeenAt.toISOString(),
      current: s._id === currentSessionId,
    }));
  }

  async revokeSession(userId: string, sessionId: string): Promise<void> {
    await this.sessions.revokeById(sessionId, userId, this.tokens.now());
  }

  async revokeOtherSessions(userId: string, currentSessionId: string): Promise<void> {
    await this.sessions.revokeAllForUser(userId, this.tokens.now(), currentSessionId);
  }

  async getMe(principal: AuthPrincipal): Promise<MeResponse> {
    const user = await this.users.findById(principal.userId);
    if (!user) {
      throw new DomainNotFoundError('User not found');
    }
    const [memberships, activeSession] = await Promise.all([
      this.memberships.findByUserAcrossInstitutions(user._id),
      this.sessions.findById(principal.sessionId),
    ]);
    const insts = await this.institutions.findManyByIds(
      memberships.map((m) => m.institutionId),
    );
    const instMap = new Map(insts.map((i) => [i._id, i]));

    return {
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        accountStatus: user.accountStatus,
        platformRole: user.platformRole,
        emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
        twoFactorEnabled: Boolean(user.twoFactor?.enabled),
        googleLinked: Boolean(user.googleId),
        locale: user.locale,
        timezone: user.timezone,
      },
      activeInstitutionId: principal.institutionId,
      activeRole: principal.role,
      sessionExpiresAt: activeSession?.expiresAt.toISOString(),
      accessExpiresInSeconds: this.tokens.accessTtlSeconds,
      memberships: memberships
        .map((m) => {
          const inst = instMap.get(m.institutionId);
          if (!inst) return null;
          return {
            membershipId: m._id,
            institutionId: inst._id,
            institutionName: inst.name,
            institutionShortCode: inst.shortCode,
            institutionStatus: inst.status,
            role: m.role,
            isOwner: m.isOwner,
            status: m.status,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    };
  }

  async switchInstitution(
    principal: AuthPrincipal,
    institutionId: string,
    meta: { ip: string; userAgent: string },
  ): Promise<AuthTokenBundle> {
    const inst = await this.institutions.findById(institutionId);
    if (!inst) {
      throw new DomainNotFoundError('Institution not found');
    }
    if (inst.status === 'SUSPENDED') {
      throw new DomainForbiddenError('Institution is suspended', 'INSTITUTION_SUSPENDED');
    }
    const mem = await this.memberships.findByUserAndInstitution(institutionId, principal.userId);
    if (!mem || mem.status !== 'ACTIVE') {
      throw new DomainForbiddenError('No active membership in this institution');
    }

    const user = await this.users.findById(principal.userId);
    if (!user) {
      throw new DomainNotFoundError('User not found');
    }

    await this.sessions.revokeById(principal.sessionId, principal.userId, this.tokens.now());
    return this.tokens.issueSessionAndTokens(user, institutionId, mem.role, meta);
  }
}
