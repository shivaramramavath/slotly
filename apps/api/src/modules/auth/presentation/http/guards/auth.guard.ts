import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppConfigService } from '../../../../../config/config.service.js';
import type { Request } from 'express';
import type { ICache } from '../../../../../shared/application/interfaces/cache.port.js';
import { CACHE_PORT } from '../../../../../shared/common/interceptors/idempotency.interceptor.js';
import { AbilityFactory, type AppAbility } from '../../../domain/ability.factory.js';
import type { AuthPrincipal } from '../../../domain/entities.js';
import { verifyAccessToken } from '../../../auth.tokens.js';
import type { SessionRepository, UserRepository } from '../../../infrastructure/persistence/repositories/repositories.js';
import type { InstitutionRepository, MembershipRepository } from '../../../../tenancy/infrastructure/repositories.js';
import { ALLOW_UNVERIFIED_KEY, IS_PUBLIC_KEY } from '../decorators/decorators.js';

export const USER_REPO = Symbol('USER_REPO');
export const SESSION_REPO = Symbol('SESSION_REPO');
export const INSTITUTION_REPO = Symbol('INSTITUTION_REPO');
export const MEMBERSHIP_REPO = Symbol('MEMBERSHIP_REPO');
export const INVITATION_REPO = Symbol('INVITATION_REPO');

export interface AuthenticatedRequest extends Request {
  principal: AuthPrincipal;
  ability: AppAbility;
  authViaCookie?: boolean;
}

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly abilityFactory = new AbilityFactory();

  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(CACHE_PORT) private readonly cache: ICache,
    @Inject(USER_REPO) private readonly users: UserRepository,
    @Inject(SESSION_REPO) private readonly sessions: SessionRepository,
    @Inject(INSTITUTION_REPO) private readonly institutions: InstitutionRepository,
    @Inject(MEMBERSHIP_REPO) private readonly memberships: MembershipRepository,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();

    let token: string | undefined;
    let authViaCookie = false;

    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies && typeof req.cookies.slotly_access === 'string') {
      token = req.cookies.slotly_access;
      authViaCookie = true;
    }

    if (!token) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Authentication required',
      });
    }

    let payload;
    try {
      payload = await verifyAccessToken(token, this.config.auth.jwtAccessSecret);
    } catch {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Invalid or expired access token',
      });
    }

    // Check permVersion in cache/DB so cached permissions never outlive a permission change
    const cachedPv = await this.cache.get<number>(`permv:${payload.sub}`);
    const user = await this.users.findById(payload.sub);
    if (!user) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Account not found' });
    }

    const currentPv = cachedPv?.value ?? user.permVersion;
    if (currentPv !== payload.pv || user.permVersion !== payload.pv) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Permissions changed; please refresh session',
      });
    }

    const session = await this.sessions.findById(payload.sid);
    if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Session has been revoked or expired',
      });
    }

    if (user.accountStatus === 'SUSPENDED') {
      throw new ForbiddenException({
        code: 'ACCOUNT_SUSPENDED',
        message: 'Your account is suspended',
      });
    }
    if (user.accountStatus === 'DEACTIVATED') {
      throw new ForbiddenException({
        code: 'ACCOUNT_DEACTIVATED',
        message: 'This account is deactivated',
      });
    }

    const allowUnverified = this.reflector.getAllAndOverride<boolean>(ALLOW_UNVERIFIED_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!user.emailVerifiedAt && !allowUnverified) {
      throw new ForbiddenException({
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Verify your email to continue',
      });
    }

    let scope: Record<string, unknown> | undefined;
    if (payload.inst && user.platformRole !== 'SUPER_ADMIN') {
      const inst = await this.institutions.findById(payload.inst);
      if (!inst || inst.status === 'SUSPENDED') {
        throw new ForbiddenException({
          code: 'INSTITUTION_SUSPENDED',
          message: 'Institution is suspended',
        });
      }
      if (inst.status === 'DEACTIVATED') {
        throw new ForbiddenException({
          code: 'ACCOUNT_DEACTIVATED',
          message: 'Institution is deactivated',
        });
      }
      const mem = await this.memberships.findByUserAndInstitution(payload.inst, user._id);
      if (!mem || mem.status === 'SUSPENDED') {
        throw new ForbiddenException({
          code: 'ACCOUNT_SUSPENDED',
          message: 'Your membership in this institution is suspended',
        });
      }
      if (mem.status === 'INACTIVE') {
        throw new ForbiddenException({
          code: 'ACCOUNT_DEACTIVATED',
          message: 'Your membership in this institution is deactivated',
        });
      }
      scope = mem.scope;
    }

    const principal: AuthPrincipal = {
      userId: user._id,
      email: user.email,
      platformRole: user.platformRole,
      institutionId: payload.inst,
      role: payload.role,
      permVersion: user.permVersion,
      sessionId: payload.sid,
      accountStatus: user.accountStatus,
      emailVerified: Boolean(user.emailVerifiedAt),
      scope,
    };

    req.principal = principal;
    req.ability = this.abilityFactory.createForPrincipal(principal);
    req.authViaCookie = authViaCookie;
    return true;
  }
}
