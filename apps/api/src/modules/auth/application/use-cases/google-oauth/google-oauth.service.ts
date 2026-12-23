import { createHash, createHmac, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { GoogleSignupCompleteRequest, Role } from '@slotly/contracts';
import {
  DomainConflictError,
  DomainForbiddenError,
  DomainUnauthorizedError,
  DomainValidationError,
} from '../../../../../shared/domain/exceptions/domain.error.js';
import { AppConfigService } from '../../../../../config/config.service.js';
import type { IAuditLog } from '../../../../../shared/application/interfaces/audit-log.port.js';
import type { ICache } from '../../../../../shared/application/interfaces/cache.port.js';
import type { IUnitOfWork } from '../../../../../shared/application/interfaces/unit-of-work.port.js';
import { CORE_TOKENS } from '../../../../../shared/application/interfaces/tokens.js';
import {
  DEFAULT_NOTIFICATION_PREFS,
  type ExternalIdentity,
  type OAuthIntent,
  type OAuthStatePayload,
} from '../../../domain/entities.js';
import {
  AUTH_TOKENS,
  type IIdentityProvider,
  type IIdentityRepository,
  type IInstitutionRepository,
  type IInvitationRepository,
  type IMembershipRepository,
  type IUserRepository,
} from '../../interfaces/auth.ports.js';
import { safeEqualHex } from '../../../auth.tokens.js';
import { AuthTokenService, type AuthTokenBundle } from '../auth-token/auth-token.service.js';

const ALLOWED_REDIRECT_PREFIXES = [
  '/dashboard',
  '/faculty',
  '/student',
  '/viewer',
  '/admin',
  '/setup',
  '/switch-institution',
  '/settings/security',
  '/projects',
];

export function isSafeRelativeRedirect(path: string | undefined): string {
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
    return '/dashboard';
  }
  if (ALLOWED_REDIRECT_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`))) {
    return path;
  }
  return '/dashboard';
}

function deriveShortCode(name: string): string {
  const words = name.replace(/[^a-zA-Z0-9\s]/g, '').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words.slice(0, 4).map((w) => w[0]?.toUpperCase() ?? '').join('');
  }
  return (words[0] ?? 'INST').slice(0, 4).toUpperCase();
}

@Injectable()
export class GoogleOAuthService {
  constructor(
    @Inject(AUTH_TOKENS.IDENTITY_PROVIDER) private readonly provider: IIdentityProvider,
    @Inject(AUTH_TOKENS.IDENTITY_REPO) private readonly identities: IIdentityRepository,
    @Inject(AUTH_TOKENS.USER_REPO) private readonly users: IUserRepository,
    @Inject(AUTH_TOKENS.INSTITUTION_REPO) private readonly institutions: IInstitutionRepository,
    @Inject(AUTH_TOKENS.MEMBERSHIP_REPO) private readonly memberships: IMembershipRepository,
    @Inject(AUTH_TOKENS.INVITATION_REPO) private readonly invitations: IInvitationRepository,
    @Inject(CORE_TOKENS.CACHE) private readonly cache: ICache,
    @Inject(CORE_TOKENS.UOW) private readonly uow: IUnitOfWork,
    @Inject(CORE_TOKENS.AUDIT_LOG) private readonly audit: IAuditLog,
    @Inject(AuthTokenService) private readonly tokens: AuthTokenService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  private signState(state: string): string {
    return createHmac('sha256', this.config.auth.csrfSecret).update(state).digest('hex');
  }

  private roleHome(role: Role | null, platformRole: 'SUPER_ADMIN' | null): string {
    if (platformRole === 'SUPER_ADMIN') return '/admin';
    if (role === 'FACULTY') return '/faculty';
    if (role === 'STUDENT') return '/student';
    if (role === 'VIEWER') return '/viewer';
    return '/dashboard';
  }

  async startOAuth(params: {
    intent: OAuthIntent;
    invitationToken?: string;
    redirect?: string;
    linkUserId?: string;
  }): Promise<{ url: string; stateCookie: string }> {
    if (!this.provider.isConfigured()) {
      throw new DomainValidationError('Google sign-in is not enabled', 'OAUTH_NOT_CONFIGURED');
    }
    if (params.intent === 'accept-invite' && !params.invitationToken) {
      throw new DomainValidationError('Invitation token is required', 'INVITATION_INVALID');
    }
    if (params.intent === 'link' && !params.linkUserId) {
      throw new DomainUnauthorizedError('Authentication required to link Google account');
    }

    const state = this.tokens.generateToken(24);
    const nonce = this.tokens.generateToken(24);
    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');

    const payload: OAuthStatePayload = {
      state,
      nonce,
      codeVerifier,
      intent: params.intent,
      invitationToken: params.invitationToken,
      redirect: isSafeRelativeRedirect(params.redirect),
      linkUserId: params.linkUserId,
      createdAt: Date.now(),
    };

    await this.cache.upsert(
      `oauth:state:${state}`,
      payload,
      0,
      this.config.auth.oauthStateTtlSeconds,
    );

    return {
      url: this.provider.buildAuthorizationUrl({ state, nonce, codeChallenge }),
      stateCookie: `${state}.${this.signState(state)}`,
    };
  }

  async handleCallback(
    params: { code?: string; state?: string; stateCookie?: string; error?: string },
    meta: { ip: string; userAgent: string; requestId?: string },
  ): Promise<{ redirectTo: string; tokens?: AuthTokenBundle }> {
    const webBase = this.config.app.baseUrl.replace(/\/$/, '');
    const fail = (code: string) => ({ redirectTo: `${webBase}/login?error=${encodeURIComponent(code)}` });

    if (params.error) {
      return fail(params.error === 'access_denied' ? 'OAUTH_CANCELLED' : 'OAUTH_FAILED');
    }
    if (!params.code || !params.state || !params.stateCookie) {
      return fail('OAUTH_STATE_INVALID');
    }

    const [cookieState, cookieSig] = params.stateCookie.split('.');
    if (
      !cookieState ||
      !cookieSig ||
      cookieState !== params.state ||
      !safeEqualHex(cookieSig, this.signState(cookieState))
    ) {
      return fail('OAUTH_STATE_INVALID');
    }

    const key = `oauth:state:${params.state}`;
    const cached = await this.cache.get<OAuthStatePayload>(key);
    await this.cache.tombstone(key, 60);
    if (!cached?.value || cached.tombstone) {
      return fail('OAUTH_STATE_EXPIRED');
    }

    let ext: ExternalIdentity;
    try {
      ext = await this.provider.exchangeCodeAndVerifyIdToken({
        code: params.code,
        codeVerifier: cached.value.codeVerifier,
        expectedNonce: cached.value.nonce,
      });
    } catch {
      return fail('OAUTH_TOKEN_INVALID');
    }

    if (!ext.emailVerified) {
      return fail('EMAIL_NOT_VERIFIED');
    }

    const st = cached.value;
    if (st.intent === 'link') {
      return this.resolveLink(st, ext, webBase, fail);
    }
    if (st.intent === 'accept-invite') {
      return this.resolveAcceptInvite(st, ext, meta, webBase, fail);
    }
    return this.resolveLoginOrSignup(st, ext, meta, webBase, fail);
  }

  private async resolveLoginOrSignup(
    st: OAuthStatePayload,
    ext: ExternalIdentity,
    meta: { ip: string; userAgent: string },
    webBase: string,
    fail: (code: string) => { redirectTo: string },
  ): Promise<{ redirectTo: string; tokens?: AuthTokenBundle }> {
    const existingIdentity = await this.identities.findByProviderSubject('google', ext.subject);
    if (existingIdentity) {
      const user = await this.users.findById(existingIdentity.userId);
      if (!user) return fail('ACCOUNT_NOT_FOUND');
      if (user.accountStatus === 'SUSPENDED') {
        return { redirectTo: `${webBase}/account-status?state=suspended` };
      }
      if (user.accountStatus === 'DEACTIVATED') {
        return { redirectTo: `${webBase}/account-status?state=deactivated` };
      }

      await this.identities.touchLastLogin(existingIdentity._id, this.tokens.now());
      const memberships = await this.memberships.findByUserAcrossInstitutions(user._id);
      const active = memberships.filter((m) => m.status === 'ACTIVE');
      const instId = user.platformRole === 'SUPER_ADMIN' ? null : (active[0]?.institutionId ?? null);
      const role: Role | null =
        user.platformRole === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : (active[0]?.role ?? null);
      const tokens = await this.tokens.issueSessionAndTokens(user, instId, role, meta);
      const target = active.length > 1 ? '/switch-institution' : this.roleHome(role, user.platformRole);
      return { redirectTo: `${webBase}${target}`, tokens };
    }

    const existingUser = await this.users.findByEmail(ext.email);
    if (existingUser) {
      // Never auto-link by email alone (prevents account takeover)
      return fail('GOOGLE_LINK_REQUIRED');
    }

    if (st.intent === 'login') {
      return fail('ACCOUNT_NOT_FOUND');
    }

    // intent === 'signup': create pending signup state for institution name step
    const pendingToken = this.tokens.generateToken(24);
    await this.cache.upsert(`oauth:pending:${pendingToken}`, { ext }, 0, 900);
    return {
      redirectTo: `${webBase}/signup/complete-google?token=${encodeURIComponent(pendingToken)}`,
    };
  }

  private async resolveLink(
    st: OAuthStatePayload,
    ext: ExternalIdentity,
    webBase: string,
    fail: (code: string) => { redirectTo: string },
  ): Promise<{ redirectTo: string }> {
    const user = st.linkUserId ? await this.users.findById(st.linkUserId) : null;
    if (!user) return fail('UNAUTHORIZED');

    const alreadySubject = await this.identities.findByProviderSubject('google', ext.subject);
    if (alreadySubject && alreadySubject.userId !== user._id) {
      return { redirectTo: `${webBase}/settings/security?error=GOOGLE_ALREADY_LINKED` };
    }
    if (user.email.toLowerCase() !== ext.email.toLowerCase()) {
      return { redirectTo: `${webBase}/settings/security?error=GOOGLE_EMAIL_MISMATCH` };
    }

    const now = this.tokens.now();
    if (!alreadySubject) {
      await this.identities.insert({
        userId: user._id,
        provider: 'google',
        subject: ext.subject,
        email: ext.email,
        createdAt: now,
        lastLoginAt: now,
      });
    }
    await this.users.updateFields(user._id, {
      googleId: ext.subject,
      emailVerifiedAt: user.emailVerifiedAt ?? now,
      accountStatus: user.accountStatus === 'UNVERIFIED' ? 'ACTIVE' : user.accountStatus,
    });
    return { redirectTo: `${webBase}/settings/security?google=linked` };
  }

  private async resolveAcceptInvite(
    st: OAuthStatePayload,
    ext: ExternalIdentity,
    meta: { ip: string; userAgent: string },
    webBase: string,
    fail: (code: string) => { redirectTo: string },
  ): Promise<{ redirectTo: string; tokens?: AuthTokenBundle }> {
    const rawToken = st.invitationToken ?? '';
    const inv = await this.invitations.findByTokenHashPlatform(this.tokens.hashToken(rawToken));
    const now = this.tokens.now();
    if (!inv || inv.status !== 'PENDING' || inv.expiresAt <= now) {
      return fail('INVITATION_INVALID');
    }
    if (inv.email.toLowerCase() !== ext.email.toLowerCase()) {
      return {
        redirectTo: `${webBase}/invitations/${encodeURIComponent(rawToken)}?error=INVITATION_EMAIL_MISMATCH`,
      };
    }

    const existingIdentity = await this.identities.findByProviderSubject('google', ext.subject);
    let user = existingIdentity
      ? await this.users.findById(existingIdentity.userId)
      : await this.users.findByEmail(ext.email);

    if (user && !existingIdentity && user.passwordHash) {
      return fail('GOOGLE_LINK_REQUIRED');
    }

    user = await this.uow.runInTransaction(async () => {
      let targetUser = user;
      if (!targetUser) {
        targetUser = await this.users.insert({
          email: ext.email,
          fullName: ext.name,
          passwordHash: null,
          googleId: ext.subject,
          emailVerifiedAt: now,
          accountStatus: 'ACTIVE',
          platformRole: null,
          permVersion: 1,
          twoFactor: { enabled: false },
          locale: 'en-IN',
          timezone: 'Asia/Kolkata',
          notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
        });
      }
      if (!existingIdentity) {
        await this.identities.insert({
          userId: targetUser._id,
          provider: 'google',
          subject: ext.subject,
          email: ext.email,
          createdAt: now,
          lastLoginAt: now,
        });
      }
      await this.memberships.insert(inv.institutionId, {
        userId: targetUser._id,
        role: inv.role,
        status: 'ACTIVE',
        isOwner: false,
      });
      await this.invitations.markAccepted(inv.institutionId, inv._id, now);
      return targetUser;
    });

    const tokens = await this.tokens.issueSessionAndTokens(user, inv.institutionId, inv.role, meta);
    return { redirectTo: `${webBase}${this.roleHome(inv.role, user.platformRole)}`, tokens };
  }

  async completeGoogleSignup(
    dto: GoogleSignupCompleteRequest,
    meta: { ip: string; userAgent: string; requestId?: string },
  ): Promise<{ userId: string; institutionId: string; tokens: AuthTokenBundle }> {
    const key = `oauth:pending:${dto.pendingToken}`;
    const cached = await this.cache.get<{ ext: ExternalIdentity }>(key);
    await this.cache.tombstone(key, 60);
    if (!cached?.value?.ext || cached.tombstone) {
      throw new DomainUnauthorizedError('Google signup session expired; please try again');
    }

    const ext = cached.value.ext;
    if (await this.users.findByEmail(ext.email)) {
      throw new DomainConflictError('An account with this email already exists');
    }

    const now = this.tokens.now();
    const { user, institution } = await this.uow.runInTransaction(async () => {
      const createdUser = await this.users.insert({
        email: ext.email,
        fullName: ext.name,
        passwordHash: null,
        googleId: ext.subject,
        emailVerifiedAt: now,
        accountStatus: 'ACTIVE',
        platformRole: null,
        permVersion: 1,
        twoFactor: { enabled: false },
        locale: 'en-IN',
        timezone: 'Asia/Kolkata',
        notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
      });

      await this.identities.insert({
        userId: createdUser._id,
        provider: 'google',
        subject: ext.subject,
        email: ext.email,
        createdAt: now,
        lastLoginAt: now,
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

      await this.audit.record({
        institutionId: createdInst._id,
        actorId: createdUser._id,
        actorRole: 'DESIGNER',
        action: 'AUTH_GOOGLE_SIGNUP',
        targetType: 'Institution',
        targetId: createdInst._id,
        requestId: meta.requestId,
      });

      return { user: createdUser, institution: createdInst };
    });

    const tokens = await this.tokens.issueSessionAndTokens(user, institution._id, 'DESIGNER', meta);
    return { userId: user._id, institutionId: institution._id, tokens };
  }

  async unlinkGoogle(userId: string): Promise<void> {
    const user = await this.users.findById(userId);
    if (!user) throw new DomainForbiddenError('User not found');
    if (!user.passwordHash) {
      throw new DomainValidationError(
        'Set a password before disconnecting your Google sign-in method',
        'LAST_AUTH_METHOD',
      );
    }
    await this.identities.deleteByUserAndProvider(userId, 'google');
    await this.users.updateFields(userId, { googleId: null });
  }
}
