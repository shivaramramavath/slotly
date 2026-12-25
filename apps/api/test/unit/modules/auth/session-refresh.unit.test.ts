import { describe, expect, it, vi } from 'vitest';
import { parseAppConfig } from '@slotly/config';
import { AppConfigService } from '../../../../src/config/config.service.js';
import { AuthSessionService } from '../../../../src/modules/auth/application/use-cases/auth-session/auth-session.service.js';
import { AuthTokenService } from '../../../../src/modules/auth/application/use-cases/auth-token/auth-token.service.js';
import type { SessionEntity, UserEntity } from '../../../../src/modules/auth/domain/entities.js';
import { DomainUnauthorizedError } from '../../../../src/shared/domain/exceptions/domain.error.js';

function makeHarness(initialNow = new Date('2026-12-25T10:00:00.000Z')) {
  let currentNow = initialNow;
  let idSeq = 1;
  const sessions = new Map<string, SessionEntity>();

  const config = new AppConfigService(
    parseAppConfig({
      NODE_ENV: 'test',
      APP_URL: 'http://localhost:3000',
      CORS_ORIGINS: 'http://localhost:3000',
      MONGO_URI: 'mongodb://127.0.0.1:27017/slotly_test',
      REDIS_URL: 'redis://127.0.0.1:6379',
      JWT_ACCESS_SECRET: 'test-access-secret-at-least-32-chars-long',
      JWT_REFRESH_SECRET: 'test-refresh-secret-at-least-32-chars-long',
      JWT_REFRESH_TTL_DAYS: '30',
      JWT_REFRESH_MAX_TTL_DAYS: '90',
      JWT_REFRESH_GRACE_SECONDS: '20',
    }),
  );

  const user: UserEntity = {
    _id: 'user_1',
    email: 'priya@aditya.edu',
    fullName: 'Priya R.',
    passwordHash: 'hash',
    googleId: null,
    emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
    accountStatus: 'ACTIVE',
    platformRole: null,
    permVersion: 1,
    twoFactor: { enabled: false },
    locale: 'en',
    timezone: 'Asia/Kolkata',
    notificationPrefs: {
      frequency: 'instant',
      events: {
        generationFinished: { inApp: true, email: true },
        generationFailed: { inApp: true, email: true },
        timetablePublished: { inApp: true, email: true },
        availabilityRequestUpdated: { inApp: true, email: true },
        invitationAccepted: { inApp: true, email: false },
        securityAlert: { inApp: true, email: true },
      },
    },
    v: 1,
    deletedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  const sessionRepo = {
    create: vi.fn(async (s: SessionEntity) => {
      sessions.set(s._id, { ...s });
      return s;
    }),
    findById: vi.fn(async (id: string) => sessions.get(id) ?? null),
    findByRefreshTokenHash: vi.fn(async (hash: string) => {
      for (const s of sessions.values()) {
        if (s.refreshTokenHash === hash) return s;
      }
      return null;
    }),
    listActiveByUser: vi.fn(async () => Array.from(sessions.values())),
    markRotated: vi.fn(async (id: string, replacedBySessionId: string, now: Date) => {
      const s = sessions.get(id);
      if (s) {
        s.revokedAt = now;
        s.replacedBySessionId = replacedBySessionId;
      }
    }),
    updateInstitution: vi.fn(),
    revokeById: vi.fn(),
    revokeFamily: vi.fn(async (familyId: string, now: Date) => {
      for (const s of sessions.values()) {
        if (s.familyId === familyId && s.revokedAt === null) {
          s.revokedAt = now;
        }
      }
    }),
    revokeAllForUser: vi.fn(),
  };

  const revocation = { revokeUserAccess: vi.fn(async () => undefined) };
  const clock = { now: () => currentNow };
  const idGen = { nextId: () => `id_${idSeq++}` };

  const tokenSvc = new AuthTokenService(
    sessionRepo as never,
    clock,
    idGen,
    config,
  );
  const sessionSvc = new AuthSessionService(
    { findById: vi.fn(async () => user) } as never,
    sessionRepo as never,
    { findManyByIds: vi.fn(async () => []) } as never,
    { findByUserAndInstitution: vi.fn(async () => ({ role: 'DESIGNER', status: 'ACTIVE' })) } as never,
    revocation as never,
    tokenSvc,
  );

  return {
    user,
    sessions,
    sessionRepo,
    revocation,
    tokenSvc,
    sessionSvc,
    advanceSeconds: (sec: number) => {
      currentNow = new Date(currentNow.getTime() + sec * 1000);
    },
  };
}

describe('AuthSessionService refresh rotation, grace window & reuse detection', () => {
  it('rotates refresh token and tolerates concurrent reuse within the 20s grace window', async () => {
    const h = makeHarness();
    const initial = await h.tokenSvc.issueSessionAndTokens(h.user, 'inst_1', 'DESIGNER', {
      ip: '127.0.0.1',
      userAgent: 'test',
    });

    // First refresh rotates initial token
    const firstRefresh = await h.sessionSvc.refreshSession(initial.refreshToken, {
      ip: '127.0.0.1',
      userAgent: 'test',
    });
    expect(firstRefresh.refreshToken).not.toBe(initial.refreshToken);

    // Concurrent second refresh with the same initial token within 5s grace window succeeds
    h.advanceSeconds(5);
    const secondRefresh = await h.sessionSvc.refreshSession(initial.refreshToken, {
      ip: '127.0.0.1',
      userAgent: 'test',
    });
    expect(secondRefresh.refreshToken).not.toBe(firstRefresh.refreshToken);
    expect(h.revocation.revokeUserAccess).not.toHaveBeenCalled();
  });

  it('revokes the entire session family on token reuse outside the grace window', async () => {
    const h = makeHarness();
    const initial = await h.tokenSvc.issueSessionAndTokens(h.user, 'inst_1', 'DESIGNER', {
      ip: '127.0.0.1',
      userAgent: 'test',
    });

    await h.sessionSvc.refreshSession(initial.refreshToken, {
      ip: '127.0.0.1',
      userAgent: 'test',
    });

    // 30s > 20s grace window -> genuine reuse
    h.advanceSeconds(30);
    await expect(
      h.sessionSvc.refreshSession(initial.refreshToken, {
        ip: '127.0.0.1',
        userAgent: 'test',
      }),
    ).rejects.toThrow(DomainUnauthorizedError);
    expect(h.revocation.revokeUserAccess).toHaveBeenCalledWith('user_1', 'refresh_token_reuse');
  });

  it('caps sliding expiry at absoluteExpiresAt (90 days)', async () => {
    const h = makeHarness();
    const initial = await h.tokenSvc.issueSessionAndTokens(h.user, 'inst_1', 'DESIGNER', {
      ip: '127.0.0.1',
      userAgent: 'test',
    });

    let currentRefresh = initial.refreshToken;
    for (let i = 0; i < 4; i++) {
      h.advanceSeconds(20 * 86400);
      const step = await h.sessionSvc.refreshSession(currentRefresh, {
        ip: '127.0.0.1',
        userAgent: 'test',
      });
      currentRefresh = step.refreshToken;
    }

    // At day 80, sliding 30d (day 110) must be capped at absoluteExpiresAt (day 90)
    const maxAllowed = new Date('2026-12-25T10:00:00.000Z').getTime() + 90 * 86400 * 1000;
    const finalSession = Array.from(h.sessions.values()).find((s) => s.revokedAt === null)!;
    expect(finalSession.expiresAt.getTime()).toBe(maxAllowed);
  });
});
