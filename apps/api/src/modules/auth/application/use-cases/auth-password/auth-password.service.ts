import { Inject, Injectable } from '@nestjs/common';
import type {
  ChangePasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  ResetPasswordRequest,
  Role,
} from '@slotly/contracts';
import { authenticator } from 'otplib';
import {
  DomainForbiddenError,
  DomainRateLimitError,
  DomainUnauthorizedError,
  DomainValidationError,
} from '../../../../../shared/domain/exceptions/domain.error.js';
import type { IOutbox } from '../../../../../shared/application/interfaces/outbox.port.js';
import { CORE_TOKENS } from '../../../../../shared/application/interfaces/tokens.js';
import {
  AUTH_TOKENS,
  type ILiveRevocation,
  type IMembershipRepository,
  type IRateLimiter,
  type IUserRepository,
} from '../../interfaces/auth.ports.js';
import { hashPassword, verifyPassword } from '../../../auth.tokens.js';
import { assertStrongPassword } from '../../../domain/password-policy.js';
import { AuthTokenService, type AuthTokenBundle } from '../auth-token/auth-token.service.js';

@Injectable()
export class AuthPasswordService {
  constructor(
    @Inject(AUTH_TOKENS.USER_REPO) private readonly users: IUserRepository,
    @Inject(AUTH_TOKENS.MEMBERSHIP_REPO) private readonly memberships: IMembershipRepository,
    @Inject(AUTH_TOKENS.RATE_LIMITER) private readonly rateLimiter: IRateLimiter,
    @Inject(AUTH_TOKENS.REVOCATION) private readonly revocation: ILiveRevocation,
    @Inject(CORE_TOKENS.OUTBOX) private readonly outbox: IOutbox,
    @Inject(AuthTokenService) private readonly tokens: AuthTokenService,
  ) {}

  private async checkLoginRateLimit(ip: string, email: string): Promise<void> {
    const { allowed } = await this.rateLimiter.consumeLoginAttempt(ip, email);
    if (!allowed) {
      throw new DomainRateLimitError('Too many login attempts. Please try again later.');
    }
  }

  async login(
    dto: LoginRequest,
    meta: { ip: string; userAgent: string },
  ): Promise<{
    tokens: AuthTokenBundle;
    needsInstitutionChoice: boolean;
    needsVerification: boolean;
  }> {
    await this.checkLoginRateLimit(meta.ip, dto.email);

    const user = await this.users.findByEmail(dto.email);
    if (!user || !user.passwordHash) {
      throw new DomainUnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const validPassword = await verifyPassword(user.passwordHash, dto.password);
    if (!validPassword) {
      throw new DomainUnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (user.accountStatus === 'SUSPENDED') {
      throw new DomainForbiddenError('Your account is suspended', 'ACCOUNT_SUSPENDED');
    }
    if (user.accountStatus === 'DEACTIVATED') {
      throw new DomainForbiddenError('This account is deactivated', 'ACCOUNT_DEACTIVATED');
    }

    if (user.twoFactor?.enabled && user.twoFactor?.secret) {
      if (!dto.totpCode) {
        throw new DomainUnauthorizedError('Two-factor authentication code required', 'TOTP_REQUIRED');
      }
      const ok = authenticator.verify({ token: dto.totpCode, secret: user.twoFactor.secret });
      if (!ok) {
        throw new DomainUnauthorizedError('Invalid authentication code', 'INVALID_CREDENTIALS');
      }
    }

    await this.rateLimiter.resetAccountAttempts(dto.email);

    const memberships = await this.memberships.findByUserAcrossInstitutions(user._id);
    const activeMemberships = memberships.filter((m) => m.status === 'ACTIVE');

    let selectedInstId: string | null = null;
    let selectedRole: Role | null = null;
    let needsInstitutionChoice = false;

    if (user.platformRole === 'SUPER_ADMIN') {
      selectedRole = 'SUPER_ADMIN';
    } else if (activeMemberships.length === 1 && activeMemberships[0]) {
      selectedInstId = activeMemberships[0].institutionId;
      selectedRole = activeMemberships[0].role;
    } else if (activeMemberships.length > 1 && activeMemberships[0]) {
      selectedInstId = activeMemberships[0].institutionId;
      selectedRole = activeMemberships[0].role;
      needsInstitutionChoice = true;
    }

    const tokens = await this.tokens.issueSessionAndTokens(
      user,
      selectedInstId,
      selectedRole,
      meta,
      undefined,
      { rememberMe: dto.rememberMe },
    );
    return {
      tokens,
      needsInstitutionChoice,
      needsVerification: !user.emailVerifiedAt,
    };
  }

  async forgotPassword(dto: ForgotPasswordRequest): Promise<{ ok: true }> {
    const user = await this.users.findByEmail(dto.email);
    if (!user) return { ok: true };

    const now = this.tokens.now();
    const rawToken = this.tokens.generateToken(32);

    await this.users.updateFields(user._id, {
      passwordResetTokenHash: this.tokens.hashToken(rawToken),
      passwordResetExpiresAt: new Date(
        now.getTime() + this.tokens.passwordResetTtlMinutes * 60 * 1000,
      ),
    });

    await this.outbox.enqueue('email.send', {
      templateKey: 'resetPassword',
      to: user.email,
      params: {
        fullName: user.fullName,
        resetUrl: `${this.tokens.baseUrl}/reset-password?token=${rawToken}`,
        expiresMinutes: this.tokens.passwordResetTtlMinutes,
      },
    });

    return { ok: true };
  }

  async resetPassword(dto: ResetPasswordRequest): Promise<{ ok: true }> {
    const tokenHash = this.tokens.hashToken(dto.token);
    const user = await this.users.findByResetTokenHash(tokenHash);
    if (
      !user ||
      !user.passwordResetExpiresAt ||
      user.passwordResetExpiresAt <= this.tokens.now()
    ) {
      throw new DomainValidationError('Reset link is invalid or has expired');
    }

    assertStrongPassword(dto.newPassword);
    const newHash = await hashPassword(dto.newPassword, this.tokens.argon2Options);
    await this.users.updateFields(user._id, {
      passwordHash: newHash,
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
    });

    await this.revocation.revokeUserAccess(user._id, 'password_reset');

    await this.outbox.enqueue('email.send', {
      templateKey: 'passwordChanged',
      to: user.email,
      params: {
        fullName: user.fullName,
        changedAtIso: this.tokens.now().toISOString(),
      },
    });

    return { ok: true };
  }

  async changePassword(userId: string, dto: ChangePasswordRequest) {
    const user = await this.users.findById(userId);
    if (!user || !user.passwordHash) {
      throw new DomainValidationError('Password login is not configured for this account');
    }
    const ok = await verifyPassword(user.passwordHash, dto.currentPassword);
    if (!ok) {
      throw new DomainUnauthorizedError('Current password is incorrect', 'INVALID_CREDENTIALS');
    }
    assertStrongPassword(dto.newPassword);
    const newHash = await hashPassword(dto.newPassword, this.tokens.argon2Options);
    await this.users.updateFields(userId, { passwordHash: newHash });
    await this.outbox.enqueue('email.send', {
      templateKey: 'passwordChanged',
      to: user.email,
      params: {
        fullName: user.fullName,
        changedAtIso: this.tokens.now().toISOString(),
      },
    });
    return { ok: true };
  }
}
