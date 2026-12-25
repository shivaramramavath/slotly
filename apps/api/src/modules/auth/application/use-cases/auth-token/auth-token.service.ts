import { Inject, Injectable } from '@nestjs/common';
import type { Role } from '@slotly/contracts';
import { AppConfigService } from '../../../../../config/config.service.js';
import type { IClock } from '../../../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../../../shared/application/interfaces/id-generator.port.js';
import { CORE_TOKENS } from '../../../../../shared/application/interfaces/tokens.js';
import type { SessionEntity, UserEntity } from '../../../domain/entities.js';
import { AUTH_TOKENS, type ISessionRepository } from '../../interfaces/auth.ports.js';
import { generateOpaqueToken, hashToken, signAccessToken } from '../../../auth.tokens.js';

export interface AuthTokenBundle {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
  sessionId: string;
  rememberMe: boolean;
  accessExpiresInSeconds: number;
  sessionExpiresAt: Date;
}

@Injectable()
export class AuthTokenService {
  constructor(
    @Inject(AUTH_TOKENS.SESSION_REPO) private readonly sessions: ISessionRepository,
    @Inject(CORE_TOKENS.CLOCK) private readonly clock: IClock,
    @Inject(CORE_TOKENS.ID_GEN) private readonly idGen: IIdGenerator,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  now(): Date {
    return this.clock.now();
  }

  get argon2Options() {
    return {
      memoryCost: this.config.auth.argon2MemoryCost,
      timeCost: this.config.auth.argon2TimeCost,
      parallelism: this.config.auth.argon2Parallelism,
    };
  }

  get emailVerifyTtlHours(): number {
    return this.config.auth.emailVerifyTtlHours;
  }

  get passwordResetTtlMinutes(): number {
    return this.config.auth.passwordResetTtlMinutes;
  }

  get accessTtlSeconds(): number {
    return this.config.auth.jwtAccessTtlSeconds;
  }

  get refreshGraceSeconds(): number {
    return this.config.auth.jwtRefreshGraceSeconds;
  }

  get baseUrl(): string {
    return this.config.app.baseUrl;
  }

  nextId(): string {
    return this.idGen.nextId();
  }

  generateToken(bytes = 32): string {
    return generateOpaqueToken(bytes);
  }

  hashToken(raw: string): string {
    return hashToken(raw);
  }

  async issueSessionAndTokens(
    user: UserEntity,
    institutionId: string | null,
    role: Role | null,
    meta: { ip: string; userAgent: string },
    familyId?: string,
    opts?: { absoluteExpiresAt?: Date; rememberMe?: boolean },
  ): Promise<AuthTokenBundle> {
    const now = this.clock.now();
    const sessionId = this.idGen.nextId();
    const refreshToken = generateOpaqueToken(48);
    const csrfToken = generateOpaqueToken(24);
    const rememberMe = opts?.rememberMe ?? true;
    const maxAbsolute = new Date(now.getTime() + this.config.auth.jwtRefreshMaxTtlSeconds * 1000);
    const absoluteExpiresAt = opts?.absoluteExpiresAt ?? maxAbsolute;
    const slidingExpiresAt = new Date(now.getTime() + this.config.auth.jwtRefreshTtlSeconds * 1000);
    const expiresAt =
      slidingExpiresAt.getTime() <= absoluteExpiresAt.getTime()
        ? slidingExpiresAt
        : absoluteExpiresAt;

    const session: SessionEntity = {
      _id: sessionId,
      userId: user._id,
      familyId: familyId ?? this.idGen.nextId(),
      refreshTokenHash: hashToken(refreshToken),
      institutionId,
      userAgent: meta.userAgent,
      ip: meta.ip,
      createdAt: now,
      lastSeenAt: now,
      expiresAt,
      absoluteExpiresAt,
      rememberMe,
      revokedAt: null,
      rotatedAt: null,
      replacedBySessionId: null,
    };
    await this.sessions.create(session);

    const accessToken = await signAccessToken(
      {
        sub: user._id,
        email: user.email,
        sid: sessionId,
        inst: institutionId,
        role,
        prole: user.platformRole,
        pv: user.permVersion,
      },
      this.config.auth.jwtAccessSecret,
      `${this.config.auth.jwtAccessTtlSeconds}s`,
    );

    return {
      accessToken,
      refreshToken,
      csrfToken,
      sessionId,
      rememberMe,
      accessExpiresInSeconds: this.config.auth.jwtAccessTtlSeconds,
      sessionExpiresAt: expiresAt,
    };
  }
}
