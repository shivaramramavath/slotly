import { Inject, Injectable } from '@nestjs/common';
import type { SignUpRequest } from '@slotly/contracts';
import {
  DomainConflictError,
  DomainRateLimitError,
  DomainValidationError,
} from '../../../../../shared/domain/exceptions/domain.error.js';
import type { IAuditLog } from '../../../../../shared/application/interfaces/audit-log.port.js';
import type { IOutbox } from '../../../../../shared/application/interfaces/outbox.port.js';
import { CORE_TOKENS } from '../../../../../shared/application/interfaces/tokens.js';
import type { IUnitOfWork } from '../../../../../shared/application/interfaces/unit-of-work.port.js';
import { DEFAULT_NOTIFICATION_PREFS, type AuthPrincipal } from '../../../domain/entities.js';
import {
  AUTH_TOKENS,
  type IInstitutionRepository,
  type IUserRepository,
} from '../../interfaces/auth.ports.js';
import { hashPassword } from '../../../auth.tokens.js';
import { assertStrongPassword } from '../../../domain/password-policy.js';
import { AuthTokenService, type AuthTokenBundle } from '../auth-token/auth-token.service.js';

function deriveShortCode(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return words
      .slice(0, 4)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
  }
  return (words[0] ?? 'INST').slice(0, 4).toUpperCase();
}

@Injectable()
export class AuthRegistrationService {
  constructor(
    @Inject(AUTH_TOKENS.USER_REPO) private readonly users: IUserRepository,
    @Inject(AUTH_TOKENS.INSTITUTION_REPO) private readonly institutions: IInstitutionRepository,
    @Inject(CORE_TOKENS.UOW) private readonly uow: IUnitOfWork,
    @Inject(CORE_TOKENS.OUTBOX) private readonly outbox: IOutbox,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(AuthTokenService) private readonly tokens: AuthTokenService,
  ) {}

  async signUp(
    dto: SignUpRequest,
    meta: { ip: string; userAgent: string; requestId?: string },
  ): Promise<{ userId: string; institutionId: string; tokens: AuthTokenBundle }> {
    assertStrongPassword(dto.password);
    const existing = await this.users.findByEmail(dto.email);
    if (existing) {
      throw new DomainConflictError('An account with this email already exists');
    }

    const now = this.tokens.now();
    const rawVerifyToken = this.tokens.generateToken(32);
    const verifyHash = this.tokens.hashToken(rawVerifyToken);
    const passwordHash = await hashPassword(dto.password, this.tokens.argon2Options);

    const { user, institution } = await this.uow.runInTransaction(async () => {
      const createdUser = await this.users.insert({
        email: dto.email,
        fullName: dto.fullName,
        passwordHash,
        googleId: null,
        emailVerifiedAt: null,
        accountStatus: 'UNVERIFIED',
        platformRole: null,
        permVersion: 1,
        twoFactor: { enabled: false },
        locale: 'en-IN',
        timezone: 'Asia/Kolkata',
        notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
        emailVerificationTokenHash: verifyHash,
        emailVerificationExpiresAt: new Date(
          now.getTime() + this.tokens.emailVerifyTtlHours * 60 * 60 * 1000,
        ),
        lastVerificationSentAt: now,
      });

      const createdInst = await this.institutions.createWithOwnerMembership(
        {
          name: dto.institutionName,
          shortCode: deriveShortCode(dto.institutionName),
          type: 'College',
          status: 'ACTIVE',
          ownerUserId: createdUser._id,
          contactEmail: createdUser.email,
          timezone: 'Asia/Kolkata',
          setupProgress: {
            profile: 'IN_PROGRESS',
            structure: 'NOT_STARTED',
            resources: 'NOT_STARTED',
            firstProject: 'NOT_STARTED',
            completedAt: null,
            dismissed: false,
            currentStep: 1,
          },
        },
        createdUser._id,
      );

      await this.outbox.enqueue(
        'email.send',
        {
          templateKey: 'verifyEmail',
          to: createdUser.email,
          params: {
            fullName: createdUser.fullName,
            verifyUrl: `${this.tokens.baseUrl}/verify-email?token=${rawVerifyToken}`,
            expiresHours: this.tokens.emailVerifyTtlHours,
          },
        },
        createdInst._id,
      );

      await this.audit.record({
        institutionId: createdInst._id,
        actorId: createdUser._id,
        actorRole: 'DESIGNER',
        action: 'AUTH_SIGNUP',
        targetType: 'Institution',
        targetId: createdInst._id,
        requestId: meta.requestId,
      });

      return { user: createdUser, institution: createdInst };
    });

    const tokens = await this.tokens.issueSessionAndTokens(user, institution._id, 'DESIGNER', meta);
    return { userId: user._id, institutionId: institution._id, tokens };
  }

  async verifyEmail(rawToken: string): Promise<{ verified: true }> {
    const tokenHash = this.tokens.hashToken(rawToken);
    const user = await this.users.findByVerificationTokenHash(tokenHash);
    if (
      !user ||
      !user.emailVerificationExpiresAt ||
      user.emailVerificationExpiresAt <= this.tokens.now()
    ) {
      throw new DomainValidationError('Verification link is invalid or has expired');
    }

    await this.users.updateFields(user._id, {
      emailVerifiedAt: this.tokens.now(),
      accountStatus: 'ACTIVE',
      emailVerificationTokenHash: null,
      emailVerificationExpiresAt: null,
    });

    return { verified: true };
  }

  async resendVerification(principal: AuthPrincipal): Promise<{ cooldownSeconds: number }> {
    const user = await this.users.findById(principal.userId);
    if (!user) {
      throw new DomainValidationError('User not found');
    }
    if (user.emailVerifiedAt) {
      return { cooldownSeconds: 0 };
    }

    const now = this.tokens.now();
    if (user.lastVerificationSentAt) {
      const elapsedSec = Math.floor((now.getTime() - user.lastVerificationSentAt.getTime()) / 1000);
      if (elapsedSec < 60) {
        throw new DomainRateLimitError(
          `Please wait ${60 - elapsedSec} seconds before resending.`,
          { retryAfterSeconds: 60 - elapsedSec },
        );
      }
    }

    const rawToken = this.tokens.generateToken(32);
    await this.users.updateFields(user._id, {
      emailVerificationTokenHash: this.tokens.hashToken(rawToken),
      emailVerificationExpiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      lastVerificationSentAt: now,
    });

    await this.outbox.enqueue(
      'email.send',
      {
        templateKey: 'verifyEmail',
        to: user.email,
        params: {
          fullName: user.fullName,
          verifyUrl: `${this.tokens.baseUrl}/verify-email?token=${rawToken}`,
          expiresHours: 24,
        },
      },
      principal.institutionId,
    );

    return { cooldownSeconds: 60 };
  }

  async changePendingEmail(principal: AuthPrincipal, newEmail: string): Promise<void> {
    const user = await this.users.findById(principal.userId);
    if (!user || user.emailVerifiedAt) {
      throw new DomainValidationError('Email can only be changed before verification here');
    }
    const taken = await this.users.findByEmail(newEmail);
    if (taken && taken._id !== user._id) {
      throw new DomainConflictError('Email is already in use');
    }
    const now = this.tokens.now();
    const rawToken = this.tokens.generateToken(32);
    await this.users.updateFields(user._id, {
      email: newEmail.toLowerCase(),
      emailVerificationTokenHash: this.tokens.hashToken(rawToken),
      emailVerificationExpiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      lastVerificationSentAt: now,
    });
    await this.outbox.enqueue('email.send', {
      templateKey: 'verifyEmail',
      to: newEmail.toLowerCase(),
      params: {
        fullName: user.fullName,
        verifyUrl: `${this.tokens.baseUrl}/verify-email?token=${rawToken}`,
        expiresHours: 24,
      },
    });
  }
}
