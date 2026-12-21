import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoClient } from 'mongodb';
import { Redis } from 'ioredis';
import { parseAppConfig } from '@slotly/config';
import { AppConfigService } from '../../config/config.service.js';
import { InMemoryAuditLog } from '../../../test/support/audit-log.inmemory.js';
import { InMemoryCache } from '../../../test/support/cache-inmemory.adapter.js';
import { FakeClock } from '../../../test/support/clock.fake.js';
import { FakeIdGenerator } from '../../../test/support/id-generator.fake.js';
import { FakeIdentityProvider } from '../../../test/support/fake-identity-provider.js';
import { FakeUnitOfWork } from '../../../test/support/unit-of-work.fake.js';
import { AuthTokenService } from './application/auth-token.service.js';
import { GoogleOAuthService } from './application/google-oauth.service.js';
import { DEFAULT_NOTIFICATION_PREFS } from './domain/entities.js';
import { IdentityRepository } from './infrastructure/identity.repository.js';
import { SessionRepository, UserRepository } from './infrastructure/repositories.js';
import {
  InstitutionRepository,
  InvitationRepository,
  MembershipRepository,
} from '../tenancy/infrastructure/repositories.js';

const MONGO_URI = 'mongodb://127.0.0.1:27017/slotly_google_oauth_test';
const REDIS_URL = 'redis://127.0.0.1:6379';

describe('Google OAuth integration', () => {
  let mongo: MongoClient;
  let redis: Redis;
  let service: GoogleOAuthService;
  let provider: FakeIdentityProvider;
  let users: UserRepository;
  let identities: IdentityRepository;
  let invitations: InvitationRepository;
  let tokenSvc: AuthTokenService;

  beforeAll(async () => {
    mongo = new MongoClient(MONGO_URI);
    await mongo.connect();
    redis = new Redis(REDIS_URL);
    const db = mongo.db();
    await Promise.all([
      db.collection('users').deleteMany({}),
      db.collection('identities').deleteMany({}),
      db.collection('institutions').deleteMany({}),
      db.collection('memberships').deleteMany({}),
      db.collection('invitations').deleteMany({}),
      db.collection('sessions').deleteMany({}),
    ]);

    const cfg = parseAppConfig({
      MONGO_URI,
      REDIS_URL,
      BASE_URL: 'http://localhost:3000',
      FEATURE_GOOGLE_OAUTH: 'true',
      GOOGLE_CLIENT_ID: 'test-client-id',
      GOOGLE_CLIENT_SECRET: 'test-client-secret',
      GOOGLE_REDIRECT_URI: 'http://localhost:3001/auth/google/callback',
    });
    const configSvc = new AppConfigService(cfg);
    const idGen = new FakeIdGenerator();
    const clock = new FakeClock();
    const cache = new InMemoryCache();
    users = new UserRepository(db, idGen, clock);
    const sessions = new SessionRepository(db);
    const institutions = new InstitutionRepository(db, idGen, clock);
    const memberships = new MembershipRepository(db, idGen, clock);
    invitations = new InvitationRepository(db, idGen, clock);
    identities = new IdentityRepository(db);
    provider = new FakeIdentityProvider();
    tokenSvc = new AuthTokenService(sessions, clock, idGen, configSvc);

    service = new GoogleOAuthService(
      provider,
      identities,
      users,
      institutions,
      memberships,
      invitations,
      cache,
      new FakeUnitOfWork(),
      new InMemoryAuditLog(),
      tokenSvc,
      configSvc,
    );
  });

  afterAll(async () => {
    await redis.quit();
    await mongo.close();
  });

  it('prevents silent account takeover when email exists with password only', async () => {
    await users.insert({
      email: 'existing@college.edu',
      fullName: 'Existing User',
      passwordHash: 'argon2-hash',
      googleId: null,
      emailVerifiedAt: new Date(),
      accountStatus: 'ACTIVE',
      platformRole: null,
      permVersion: 1,
      twoFactor: { enabled: false },
      locale: 'en-IN',
      timezone: 'Asia/Kolkata',
      notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
    });

    const { url, stateCookie } = await service.startOAuth({ intent: 'login' });
    const state = new URL(url).searchParams.get('state')!;
    provider.nextIdentity = {
      provider: 'google',
      subject: 'sub-takeover-attempt',
      email: 'existing@college.edu',
      emailVerified: true,
      name: 'Existing User',
    };

    const res = await service.handleCallback(
      { code: 'ok', state, stateCookie },
      { ip: '127.0.0.1', userAgent: 'vitest' },
    );
    expect(res.tokens).toBeUndefined();
    expect(res.redirectTo).toContain('/login?error=GOOGLE_LINK_REQUIRED');
  });

  it('completes Google signup -> pending institution step -> login with cookies', async () => {
    const { url, stateCookie } = await service.startOAuth({ intent: 'signup' });
    const state = new URL(url).searchParams.get('state')!;
    provider.nextIdentity = {
      provider: 'google',
      subject: 'sub-new-user-1',
      email: 'founder@newinst.edu',
      emailVerified: true,
      name: 'Founder User',
    };

    const cb = await service.handleCallback(
      { code: 'ok', state, stateCookie },
      { ip: '127.0.0.1', userAgent: 'vitest' },
    );
    expect(cb.redirectTo).toContain('/signup/complete-google?token=');
    const pendingToken = new URL(cb.redirectTo).searchParams.get('token')!;

    const done = await service.completeGoogleSignup(
      { pendingToken, institutionName: 'New Institute', acceptTerms: true },
      { ip: '127.0.0.1', userAgent: 'vitest' },
    );
    expect(done.tokens.accessToken).toBeTruthy();

    // Replay of state fails
    const replay = await service.handleCallback(
      { code: 'ok', state, stateCookie },
      { ip: '127.0.0.1', userAgent: 'vitest' },
    );
    expect(replay.redirectTo).toContain('/login?error=OAUTH_STATE_EXPIRED');

    // Unlink blocked when user has no password
    await expect(service.unlinkGoogle(done.userId)).rejects.toThrow();
  });

  it('rejects accept-invite when Google email does not match invitation email', async () => {
    const rawInvToken = 'inv-raw-token-1234567890';
    await invitations.insert('inst_inv_1', {
      email: 'invited@college.edu',
      role: 'FACULTY',
      tokenHash: tokenSvc.hashToken(rawInvToken),
      invitedByUserId: 'u_des',
      invitedByName: 'Designer',
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 86400_000),
    });

    const { url, stateCookie } = await service.startOAuth({
      intent: 'accept-invite',
      invitationToken: rawInvToken,
    });
    const state = new URL(url).searchParams.get('state')!;
    provider.nextIdentity = {
      provider: 'google',
      subject: 'sub-wrong-email',
      email: 'attacker@other.edu',
      emailVerified: true,
      name: 'Other Person',
    };

    const res = await service.handleCallback(
      { code: 'ok', state, stateCookie },
      { ip: '127.0.0.1', userAgent: 'vitest' },
    );
    expect(res.tokens).toBeUndefined();
    expect(res.redirectTo).toContain('error=INVITATION_EMAIL_MISMATCH');
  });
});
