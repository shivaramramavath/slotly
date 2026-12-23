import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import type { MongoClient } from 'mongodb';
import { CLOCK_PORT, ID_GEN_PORT } from '../../shared/application/interfaces/tokens.js';
import type { IClock } from '../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../shared/application/interfaces/id-generator.port.js';
import { REDIS_CLIENT } from '../../infrastructure/cache/cache.module.js';
import { MONGO_CLIENT } from '../../infrastructure/database/database.module.js';
import type { Redis } from 'ioredis';
import {
  InstitutionRepository,
  InvitationRepository,
  MembershipRepository,
} from '../tenancy/infrastructure/repositories.js';
import { AuthInvitationService } from './application/auth-invitation.service.js';
import { AuthPasswordService } from './application/auth-password.service.js';
import { AuthProfileService } from './application/auth-profile.service.js';
import { AuthRegistrationService } from './application/auth-registration.service.js';
import { AuthSessionService } from './application/auth-session.service.js';
import { AuthTokenService } from './application/auth-token.service.js';
import { AuthService } from './application/auth.service.js';
import { GoogleOAuthService } from './application/google-oauth.service.js';
import { AppConfigService } from '../../config/config.service.js';
import { AUTH_TOKENS } from './domain/ports.js';
import { GoogleIdentityAdapter } from './infrastructure/google-identity.adapter.js';
import { IdentityRepository } from './infrastructure/identity.repository.js';
import { RedisRateLimiter } from './infrastructure/rate-limiter.adapter.js';
import { SessionRepository, UserRepository } from './infrastructure/repositories.js';
import { LiveRevocationService } from './infrastructure/revocation.service.js';
import { AuthController } from './presentation/auth.controller.js';
import { GoogleOAuthController } from './presentation/google-oauth.controller.js';
import {
  AuthGuard,
  INSTITUTION_REPO,
  INVITATION_REPO,
  MEMBERSHIP_REPO,
  SESSION_REPO,
  USER_REPO,
} from './presentation/auth.guard.js';
import { CsrfGuard } from './presentation/csrf.guard.js';
import { RolesGuard } from './presentation/roles.guard.js';

@Global()
@Module({
  controllers: [AuthController, GoogleOAuthController],
  providers: [
    {
      provide: USER_REPO,
      useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
        new UserRepository(client.db(), idGen, clock),
      inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
    },
    {
      provide: SESSION_REPO,
      useFactory: (client: MongoClient) => new SessionRepository(client.db()),
      inject: [MONGO_CLIENT],
    },
    {
      provide: INSTITUTION_REPO,
      useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
        new InstitutionRepository(client.db(), idGen, clock),
      inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
    },
    {
      provide: MEMBERSHIP_REPO,
      useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
        new MembershipRepository(client.db(), idGen, clock),
      inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
    },
    {
      provide: INVITATION_REPO,
      useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
        new InvitationRepository(client.db(), idGen, clock),
      inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
    },
    {
      provide: AUTH_TOKENS.USER_REPO,
      useExisting: USER_REPO,
    },
    {
      provide: AUTH_TOKENS.SESSION_REPO,
      useExisting: SESSION_REPO,
    },
    {
      provide: AUTH_TOKENS.INSTITUTION_REPO,
      useExisting: INSTITUTION_REPO,
    },
    {
      provide: AUTH_TOKENS.MEMBERSHIP_REPO,
      useExisting: MEMBERSHIP_REPO,
    },
    {
      provide: AUTH_TOKENS.INVITATION_REPO,
      useExisting: INVITATION_REPO,
    },
    {
      provide: AUTH_TOKENS.RATE_LIMITER,
      useFactory: (redis: Redis, cfg: AppConfigService) =>
        new RedisRateLimiter(
          redis,
          cfg.limits.loginMaxAttempts,
          cfg.limits.loginLockoutMinutes,
        ),
      inject: [REDIS_CLIENT, AppConfigService],
    },
    LiveRevocationService,
    {
      provide: AUTH_TOKENS.REVOCATION,
      useExisting: LiveRevocationService,
    },
    AuthTokenService,
    AuthSessionService,
    AuthRegistrationService,
    AuthInvitationService,
    AuthPasswordService,
    AuthProfileService,
    AuthService,
    {
      provide: AUTH_TOKENS.IDENTITY_REPO,
      useFactory: (client: MongoClient) => new IdentityRepository(client.db()),
      inject: [MONGO_CLIENT],
    },
    GoogleIdentityAdapter,
    {
      provide: AUTH_TOKENS.IDENTITY_PROVIDER,
      useExisting: GoogleIdentityAdapter,
    },
    GoogleOAuthService,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [
    USER_REPO,
    SESSION_REPO,
    INSTITUTION_REPO,
    MEMBERSHIP_REPO,
    INVITATION_REPO,
    {
      provide: AUTH_TOKENS.USER_REPO,
      useExisting: USER_REPO,
    },
    {
      provide: AUTH_TOKENS.SESSION_REPO,
      useExisting: SESSION_REPO,
    },
    {
      provide: AUTH_TOKENS.INSTITUTION_REPO,
      useExisting: INSTITUTION_REPO,
    },
    {
      provide: AUTH_TOKENS.MEMBERSHIP_REPO,
      useExisting: MEMBERSHIP_REPO,
    },
    {
      provide: AUTH_TOKENS.INVITATION_REPO,
      useExisting: INVITATION_REPO,
    },
    {
      provide: AUTH_TOKENS.RATE_LIMITER,
      useFactory: (redis: Redis, cfg: AppConfigService) =>
        new RedisRateLimiter(
          redis,
          cfg.limits.loginMaxAttempts,
          cfg.limits.loginLockoutMinutes,
        ),
      inject: [REDIS_CLIENT, AppConfigService],
    },
    LiveRevocationService,
    {
      provide: AUTH_TOKENS.REVOCATION,
      useExisting: LiveRevocationService,
    },
    AuthTokenService,
    AuthSessionService,
    AuthRegistrationService,
    AuthInvitationService,
    AuthPasswordService,
    AuthProfileService,
    AuthService,
    {
      provide: AUTH_TOKENS.IDENTITY_REPO,
      useFactory: (client: MongoClient) => new IdentityRepository(client.db()),
      inject: [MONGO_CLIENT],
    },
    GoogleIdentityAdapter,
    {
      provide: AUTH_TOKENS.IDENTITY_PROVIDER,
      useExisting: GoogleIdentityAdapter,
    },
    GoogleOAuthService,
  ],
})
export class AuthModule {}
