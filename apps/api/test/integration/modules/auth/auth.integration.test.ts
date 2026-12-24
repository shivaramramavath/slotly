import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import type { Redis } from 'ioredis';
import type { MongoClient } from 'mongodb';
import request from 'supertest';
import { ulid } from 'ulid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../../../src/app.module.js';
import { REDIS_CLIENT } from '../../../../src/infrastructure/cache/cache.module.js';
import { MONGO_CLIENT } from '../../../../src/infrastructure/database/database.module.js';
import { GlobalExceptionFilter } from '../../../../src/shared/common/filters/global-exception.filter.js';
import { hashToken } from '../../../../src/modules/auth/auth.tokens.js';
import { LiveRevocationService } from '../../../../src/modules/auth/infrastructure/cache/revocation.service.js';
import {
  INVITATION_REPO,
  MEMBERSHIP_REPO,
  USER_REPO,
} from '../../../../src/modules/auth/presentation/http/guards/auth.guard.js';
import type { UserRepository } from '../../../../src/modules/auth/infrastructure/persistence/repositories/repositories.js';
import type {
  InvitationRepository,
  MembershipRepository,
} from '../../../../src/modules/tenancy/infrastructure/persistence/repositories/repositories.js';
import { EMAIL_LOG_REPO, SUPPRESSION_REPO } from '../../../../src/modules/notifications/presentation/http/controllers/brevo-webhook.controller.js';
import type {
  EmailLogRepository,
  SuppressionListRepository,
} from '../../../../src/modules/notifications/infrastructure/persistence/repositories/repositories.js';

function extractCookies(setCookie: string[] | string | undefined): Record<string, string> {
  const arr = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const map: Record<string, string> = {};
  for (const item of arr) {
    const [pair] = item.split(';');
    if (!pair) continue;
    const idx = pair.indexOf('=');
    if (idx > 0) {
      map[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
    }
  }
  return map;
}

describe('Phase 1 Auth, Tenancy, Invitations & Brevo Integration', () => {
  let app: INestApplication;
  let mongo: MongoClient;
  let redis: Redis;
  let users: UserRepository;
  let memberships: MembershipRepository;
  let invitations: InvitationRepository;
  let emailLogs: EmailLogRepository;
  let suppressions: SuppressionListRepository;
  let revocation: LiveRevocationService;

  const dbName = `slotly_p1_test_${ulid()}`;

  beforeAll(async () => {
    process.env.MONGO_URI = `mongodb://localhost:27017/${dbName}?replicaSet=rs0&directConnection=true`;
    process.env.REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';
    process.env.JWT_ACCESS_SECRET = 'integration-access-secret-32-chars-min';
    process.env.JWT_REFRESH_SECRET = 'integration-refresh-secret-32-chars-min';
    process.env.BREVO_WEBHOOK_TOKEN = 'test-webhook-secret';

    app = await NestFactory.create(AppModule, { logger: false });
    app.use(cookieParser());
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();

    mongo = app.get(MONGO_CLIENT);
    redis = app.get(REDIS_CLIENT);
    users = app.get(USER_REPO);
    memberships = app.get(MEMBERSHIP_REPO);
    invitations = app.get(INVITATION_REPO);
    emailLogs = app.get(EMAIL_LOG_REPO);
    suppressions = app.get(SUPPRESSION_REPO);
    revocation = app.get(LiveRevocationService);

    await redis.flushdb();
  });

  afterAll(async () => {
    await mongo.db().dropDatabase();
    await mongo.close();
    await redis.quit();
    await app.close();
  });

  it('rejects role injection on signup, creates atomic designer + institution, and enforces verification + CSRF', async () => {
    const server = app.getHttpServer();

    // 1. Attempt role injection -> rejected by strict Zod schema
    const badRes = await request(server).post('/auth/signup').send({
      fullName: 'Attacker',
      institutionName: 'Evil Inst',
      email: 'attacker@evil.edu',
      password: 'Password1',
      acceptTerms: true,
      role: 'SUPER_ADMIN',
    });
    expect(badRes.status).toBe(400);
    expect(badRes.body.code).toBe('VALIDATION_FAILED');

    // 2. Valid signup
    const signupRes = await request(server).post('/auth/signup').send({
      fullName: 'Priya R.',
      institutionName: 'Aditya Institute',
      email: 'priya@aditya.edu',
      password: 'Password1',
      acceptTerms: true,
    });
    expect(signupRes.status).toBe(201);
    const { userId, institutionId, csrfToken } = signupRes.body;
    const cookies = extractCookies(signupRes.headers['set-cookie']);
    expect(cookies.slotly_access).toBeTruthy();
    expect(cookies.slotly_refresh).toBeTruthy();

    // 3. Unverified user cannot hit protected tenant route
    const unverifiedProbe = await request(server)
      .get(`/institutions/${institutionId}/resources-probe`)
      .set('Cookie', [`slotly_access=${cookies.slotly_access}`]);
    expect(unverifiedProbe.status).toBe(403);
    expect(unverifiedProbe.body.code).toBe('EMAIL_NOT_VERIFIED');

    // 4. Verify token is stored hashed only
    const storedUser = await users.findById(userId);
    expect(storedUser?.emailVerificationTokenHash).toHaveLength(64);

    // 5. CSRF check on cookie mutation without X-CSRF-Token
    const csrfFail = await request(server)
      .post('/auth/resend-verification')
      .set('Cookie', [`slotly_access=${cookies.slotly_access}`, `slotly_csrf=${csrfToken}`]);
    expect(csrfFail.status).toBe(403);
    expect(csrfFail.body.code).toBe('CSRF_INVALID');

    // Mark verified directly to test post-verification flow
    await users.updateFields(userId, {
      emailVerifiedAt: new Date(),
      accountStatus: 'ACTIVE',
      emailVerificationTokenHash: null,
    });

    const okProbe = await request(server)
      .get(`/institutions/${institutionId}/resources-probe`)
      .set('Cookie', [`slotly_access=${cookies.slotly_access}`]);
    expect(okProbe.status).toBe(200);
    expect(okProbe.body.role).toBe('DESIGNER');
  });

  it('prevents account enumeration, rate-limits brute force, and revokes family on refresh reuse', async () => {
    const server = app.getHttpServer();

    const r1 = await request(server)
      .post('/auth/login')
      .send({ email: 'nonexistent@inst.edu', password: 'Password1' });
    const r2 = await request(server)
      .post('/auth/login')
      .send({ email: 'priya@aditya.edu', password: 'WrongPassword1' });

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r1.body.message).toBe(r2.body.message);

    // Login validly
    const loginRes = await request(server)
      .post('/auth/login')
      .send({ email: 'priya@aditya.edu', password: 'Password1' });
    expect(loginRes.status).toBe(200);
    const cookies1 = extractCookies(loginRes.headers['set-cookie']);

    // Rotate refresh token once
    const ref1 = await request(server)
      .post('/auth/refresh')
      .set('Cookie', [`slotly_refresh=${cookies1.slotly_refresh}`]);
    expect(ref1.status).toBe(200);

    // Reuse old refresh token -> family revoked!
    const reuse = await request(server)
      .post('/auth/refresh')
      .set('Cookie', [`slotly_refresh=${cookies1.slotly_refresh}`]);
    expect(reuse.status).toBe(401);
    expect(reuse.body.message).toContain('reuse detected');

    // Rate limit brute force on IP/account
    for (let i = 0; i < 11; i += 1) {
      await request(server)
        .post('/auth/login')
        .send({ email: 'brute@inst.edu', password: 'Bad1Password' });
    }
    const limited = await request(server)
      .post('/auth/login')
      .send({ email: 'brute@inst.edu', password: 'Bad1Password' });
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('RATE_LIMITED');
  });

  it('enforces cross-tenant isolation for Faculty and live suspension kick', async () => {
    const server = app.getHttpServer();

    // Create Faculty user in Inst A
    const instA = await request(server).post('/auth/signup').send({
      fullName: 'Owner A',
      institutionName: 'Inst A',
      email: 'ownera@a.edu',
      password: 'Password1',
      acceptTerms: true,
    });
    const instAId = instA.body.institutionId;

    const rawInvite = 'invite-token-faculty-1234567890';
    await invitations.insert(instAId, {
      email: 'rao@a.edu',
      role: 'FACULTY',
      tokenHash: hashToken(rawInvite),
      invitedByUserId: instA.body.userId,
      invitedByName: 'Owner A',
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 86400_000),
    });

    const inspectRes = await request(server).get(`/invitations/${rawInvite}`);
    expect(inspectRes.status).toBe(200);
    expect(inspectRes.body.state).toBe('valid');

    const acceptRes = await request(server).post('/invitations/accept').send({
      token: rawInvite,
      fullName: 'Dr. Rao',
      password: 'Password1',
    });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.role).toBe('FACULTY');
    const facCookies = extractCookies(acceptRes.headers['set-cookie']);

    // Faculty from Inst A tries to access Inst B -> 403 TENANT_FORBIDDEN
    const crossTenant = await request(server)
      .get('/institutions/inst_other_999/resources-probe')
      .set('Cookie', [`slotly_access=${facCookies.slotly_access}`]);
    expect(crossTenant.status).toBe(403);
    expect(crossTenant.body.code).toBe('TENANT_FORBIDDEN');

    // Live suspension kick invalidates existing token immediately
    const facUser = await users.findByEmail('rao@a.edu');
    expect(facUser).not.toBeNull();
    await revocation.revokeUserAccess(facUser!._id, 'suspended');

    const afterKick = await request(server)
      .get(`/institutions/${instAId}/resources-probe`)
      .set('Cookie', [`slotly_access=${facCookies.slotly_access}`]);
    expect(afterKick.status).toBe(401);

    // Ensure accepted invitation now reports 'accepted'
    const postAcceptInspect = await request(server).get(`/invitations/${rawInvite}`);
    expect(postAcceptInspect.body.state).toBe('accepted');
    void memberships;
  });

  it('processes Brevo hard_bounce webhook, marks invitation delivery failed, and suppresses email', async () => {
    const server = app.getHttpServer();

    const inv = await invitations.insert('inst_brevo', {
      email: 'bounced@aditya.edu',
      role: 'FACULTY',
      tokenHash: hashToken('bounce-tok-12345678901234'),
      invitedByUserId: 'u_1',
      invitedByName: 'Priya',
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 86400_000),
    });

    const log = await emailLogs.createQueued({
      institutionId: 'inst_brevo',
      to: 'bounced@aditya.edu',
      templateKey: 'invitation',
      params: {},
      invitationId: inv._id,
    });

    const webhookRes = await request(server)
      .post('/webhooks/brevo')
      .set('Authorization', 'Bearer test-webhook-secret')
      .send({
        event: 'hard_bounce',
        email: 'bounced@aditya.edu',
        ts_event: Math.floor(Date.now() / 1000),
        tags: [`emailLogId:${log._id}`],
      });

    expect(webhookRes.status).toBe(200);
    const updatedLog = await emailLogs.findById(log._id);
    expect(updatedLog?.status).toBe('hard_bounce');

    const updatedInv = await invitations.findByIdPlatform(inv._id);
    expect(updatedInv?.status).toBe('DELIVERY_FAILED');
    expect(await suppressions.isSuppressed('bounced@aditya.edu')).toBe(true);
  });
});
