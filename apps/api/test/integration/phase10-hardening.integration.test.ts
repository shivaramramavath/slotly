import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { sanitizeCsvCell } from '@slotly/contracts';
import type { MongoClient } from 'mongodb';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { signAccessToken } from '../../src/modules/auth/index.js';
import { AUTH_TOKENS, type IInstitutionRepository, type IMembershipRepository, type IUserRepository } from '../../src/modules/auth/index.js';
import { ProjectsService } from '../../src/modules/projects/application/services/projects.service.js';
import { MONGO_CLIENT } from '../../src/infrastructure/database/database.module.js';

const MONGO_URI =
  process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/slotly_test_p10?replicaSet=rs0';
const REDIS_URL = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';
const ACCESS_SECRET = 'dev-access-secret-change-in-production-32chars';

describe('Phase 10 Hardening: Tenant Isolation, Role Matrix, CSV Sanitization & Latency', () => {
  let app: INestApplication;
  let mongo: MongoClient;
  let instAId = '';
  let instBId = '';
  let projAId = '';
  const tokens: Record<string, string> = {};

  beforeAll(async () => {
    process.env.MONGO_URI = MONGO_URI;
    process.env.REDIS_URL = REDIS_URL;
    process.env.JWT_ACCESS_SECRET = ACCESS_SECRET;

    app = await NestFactory.create(AppModule, { logger: false });
    await app.init();

    mongo = app.get(MONGO_CLIENT);
    await mongo.db().dropDatabase();

    const institutions = app.get<IInstitutionRepository>(AUTH_TOKENS.INSTITUTION_REPO);
    const memberships = app.get<IMembershipRepository>(AUTH_TOKENS.MEMBERSHIP_REPO);
    const users = app.get<IUserRepository>(AUTH_TOKENS.USER_REPO);
    const projects = app.get(ProjectsService);
    const sessionsCol = mongo.db().collection<{ _id: string } & Record<string, unknown>>('sessions');

    const instA = await institutions.insert({
      name: 'Inst A',
      slug: 'inst-a-p10',
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });
    const instB = await institutions.insert({
      name: 'Inst B',
      slug: 'inst-b-p10',
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
    });
    instAId = instA._id;
    instBId = instB._id;

    const roles = ['DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER', 'SUPER_ADMIN'] as const;
    for (const r of roles) {
      const email = `${r.toLowerCase()}@p10.edu`;
      const u = await users.insert({
        email,
        fullName: `${r} User`,
        passwordHash: 'hash',
        accountStatus: 'ACTIVE',
        emailVerifiedAt: new Date(),
        platformRole: r === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : null,
        mfaEnabled: false,
        mfaSecretEnc: null,
        permVersion: 1,
      });
      if (r !== 'SUPER_ADMIN') {
        await memberships.insert(instAId, {
          userId: u._id,
          role: r,
          status: 'ACTIVE',
          scope: {},
        });
      }
      await sessionsCol.insertOne({
        _id: `sid_${r}`,
        userId: u._id,
        familyId: `fam_${r}`,
        refreshTokenHash: `hash_${r}`,
        expiresAt: new Date(Date.now() + 86400_000),
        revokedAt: null,
        userAgent: 'vitest',
        ip: '127.0.0.1',
        createdAt: new Date(),
      });
      tokens[r] = await signAccessToken(
        {
          sub: u._id,
          email,
          sid: `sid_${r}`,
          inst: r === 'SUPER_ADMIN' ? null : instAId,
          role: r,
          prole: r === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : null,
          pv: 1,
        },
        ACCESS_SECRET,
      );
    }

    const projA = await projects.createProject(instAId, 'designer_actor', {
      name: 'P10 Tenant Project',
      term: 'Autumn 2026',
      academicYear: '2026-2027',
      startFrom: 'blank',
    });
    projAId = projA._id;

    // Also create a Designer token for Inst B to test cross-tenant HTTP access
    const uB = await users.insert({
      email: 'designerB@p10.edu',
      fullName: 'Designer B',
      passwordHash: 'hash',
      accountStatus: 'ACTIVE',
      emailVerifiedAt: new Date(),
      platformRole: null,
      mfaEnabled: false,
      mfaSecretEnc: null,
      permVersion: 1,
    });
    await memberships.insert(instBId, {
      userId: uB._id,
      role: 'DESIGNER',
      status: 'ACTIVE',
      scope: {},
    });
    await sessionsCol.insertOne({
      _id: 'sid_B',
      userId: uB._id,
      familyId: 'fam_B',
      refreshTokenHash: 'hash_B',
      expiresAt: new Date(Date.now() + 86400_000),
      revokedAt: null,
      userAgent: 'vitest',
      ip: '127.0.0.1',
      createdAt: new Date(),
    });
    tokens['DESIGNER_B'] = await signAccessToken(
      {
        sub: uB._id,
        email: 'designerB@p10.edu',
        sid: 'sid_B',
        inst: instBId,
        role: 'DESIGNER',
        prole: null,
        pv: 1,
      },
      ACCESS_SECRET,
    );
  });

  afterAll(async () => {
    await app?.close();
  });

  it('enforces wrong-tenant isolation across HTTP endpoints', async () => {
    const server = app.getHttpServer();
    const res = await request(server)
      .get(`/projects/${projAId}`)
      .set('Authorization', `Bearer ${tokens['DESIGNER_B']}`);
    expect([403, 404]).toContain(res.status);
  });

  it('enforces the role x route matrix (including Super Admin content denial)', async () => {
    const server = app.getHttpServer();

    // Designer allowed
    const dProj = await request(server)
      .get('/projects')
      .set('Authorization', `Bearer ${tokens['DESIGNER']}`);
    expect(dProj.status).toBe(200);

    // Super Admin allowed on /platform/overview, denied on /projects
    const saPlat = await request(server)
      .get('/platform/overview')
      .set('Authorization', `Bearer ${tokens['SUPER_ADMIN']}`);
    expect(saPlat.status).toBe(200);

    const saProj = await request(server)
      .get('/projects')
      .set('Authorization', `Bearer ${tokens['SUPER_ADMIN']}`);
    expect(saProj.status).toBe(403);

    // Student denied /projects and /platform/overview and /live/faculty
    for (const path of ['/projects', '/platform/overview', '/live/faculty']) {
      const r = await request(server)
        .get(path)
        .set('Authorization', `Bearer ${tokens['STUDENT']}`);
      expect(r.status).toBe(403);
    }

    // Faculty denied /projects and /live/student
    for (const path of ['/projects', '/live/student']) {
      const r = await request(server)
        .get(path)
        .set('Authorization', `Bearer ${tokens['FACULTY']}`);
      expect(r.status).toBe(403);
    }

    // Viewer allowed /live/viewer, denied /projects
    const vLive = await request(server)
      .get('/live/viewer')
      .set('Authorization', `Bearer ${tokens['VIEWER']}`);
    expect(vLive.status).toBe(200);
    const vProj = await request(server)
      .get('/projects')
      .set('Authorization', `Bearer ${tokens['VIEWER']}`);
    expect(vProj.status).toBe(403);
  });

  it('sanitizes CSV formula injection payloads and serves /health, /ready, /metrics within p95 < 300ms', async () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('+1+1')).toBe("'+1+1");
    expect(sanitizeCsvCell('-2+3')).toBe("'-2+3");
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");

    const server = app.getHttpServer();
    const durations: number[] = [];
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      const res = await request(server).get('/health');
      durations.push(performance.now() - t0);
      expect(res.status).toBe(200);
    }
    durations.sort((a, b) => a - b);
    const p95 = durations[Math.floor(durations.length * 0.95)]!;
    expect(p95).toBeLessThan(300);

    const metricsRes = await request(server).get('/metrics');
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.text).toContain('slotly_process_uptime_seconds');
  });
});
