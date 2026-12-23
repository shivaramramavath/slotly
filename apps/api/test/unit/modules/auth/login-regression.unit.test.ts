import { describe, expect, it, vi } from 'vitest';
import { AppConfigService } from '../../../../src/config/config.service.js';
import { parseAppConfig } from '@slotly/config';
import { FakeClock } from '../../../support/clock.fake.js';
import { FakeIdGenerator } from '../../../support/id-generator.fake.js';
import { AuthPasswordService } from '../../../../src/modules/auth/application/use-cases/auth-password/auth-password.service.js';
import { AuthTokenService } from '../../../../src/modules/auth/application/use-cases/auth-token/auth-token.service.js';
import { hashPassword } from '../../../../src/modules/auth/auth.tokens.js';

describe('AuthPasswordService defensive twoFactor regression', () => {
  it('logs in cleanly when a legacy/seeded user document omits twoFactor', async () => {
    const cfg = new AppConfigService(
      parseAppConfig({
        MONGO_URI: 'mongodb://127.0.0.1:27017/slotly_test',
        REDIS_URL: 'redis://127.0.0.1:6379',
      }),
    );
    const passwordHash = await hashPassword('SlotlyDemo!2026');
    const legacyUser = {
      _id: 'u_legacy',
      email: 'priya@aditya.edu',
      fullName: 'Priya R.',
      passwordHash,
      googleId: null,
      emailVerifiedAt: new Date(),
      accountStatus: 'ACTIVE' as const,
      platformRole: null,
      permVersion: 1,
      // intentionally omit twoFactor to simulate legacy/seed docs
      locale: 'en-IN',
      timezone: 'Asia/Kolkata',
      notificationPrefs: {},
      v: 1,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const sessions = { create: vi.fn().mockResolvedValue({}) } as never;
    const tokenSvc = new AuthTokenService(sessions, new FakeClock(), new FakeIdGenerator(), cfg);
    const svc = new AuthPasswordService(
      { findByEmail: vi.fn().mockResolvedValue(legacyUser) } as never,
      {
        findByUserAcrossInstitutions: vi
          .fn()
          .mockResolvedValue([{ institutionId: 'inst_1', role: 'DESIGNER', status: 'ACTIVE' }]),
      } as never,
      {
        consumeLoginAttempt: vi.fn().mockResolvedValue({ allowed: true }),
        resetAccountAttempts: vi.fn().mockResolvedValue(undefined),
      } as never,
      {} as never,
      {} as never,
      tokenSvc,
    );

    const res = await svc.login(
      { email: 'priya@aditya.edu', password: 'SlotlyDemo!2026' },
      { ip: '127.0.0.1', userAgent: 'vitest' },
    );
    expect(res.tokens.accessToken).toBeTruthy();
    expect(res.needsVerification).toBe(false);
  });
});
