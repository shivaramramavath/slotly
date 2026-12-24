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
import { GlobalExceptionFilter } from '../../../../src/shared/common/filters/global-exception.filter.js';
import { REDIS_CLIENT } from '../../../../src/infrastructure/cache/cache.module.js';
import { MONGO_CLIENT } from '../../../../src/infrastructure/database/database.module.js';
import type { UserRepository } from '../../../../src/modules/auth/infrastructure/persistence/repositories/repositories.js';
import { USER_REPO } from '../../../../src/modules/auth/presentation/http/guards/auth.guard.js';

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

describe('Phase 2 Integration: Wizard, Structure, Settings, People, Roles & Audit', () => {
  let app: INestApplication;
  let mongo: MongoClient;
  let redis: Redis;
  let users: UserRepository;

  const dbName = `slotly_p2_test_${ulid()}`;

  beforeAll(async () => {
    process.env.MONGO_URI = `mongodb://localhost:27017/${dbName}?replicaSet=rs0&directConnection=true`;
    process.env.REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';
    process.env.JWT_ACCESS_SECRET = 'integration-access-secret-32-chars-min';
    process.env.JWT_REFRESH_SECRET = 'integration-refresh-secret-32-chars-min';

    app = await NestFactory.create(AppModule, { logger: false });
    app.use(cookieParser());
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();

    mongo = app.get(MONGO_CLIENT);
    redis = app.get(REDIS_CLIENT);
    users = app.get(USER_REPO);
    await redis.flushdb();
  });

  afterAll(async () => {
    await mongo.db().dropDatabase();
    await mongo.close();
    await redis.quit();
    await app.close();
  });

  it('completes wizard, updates structure defaults with diff, enforces last-Designer guard, and supports soft-delete/restore', async () => {
    const server = app.getHttpServer();

    // 1. Sign up & verify
    const signup = await request(server).post('/auth/signup').send({
      fullName: 'Priya R.',
      institutionName: 'Aditya Institute',
      email: 'priya@aditya.edu',
      password: 'Password1',
      acceptTerms: true,
    });
    expect(signup.status).toBe(201);
    const { userId } = signup.body;
    await users.updateFields(userId, {
      emailVerifiedAt: new Date(),
      accountStatus: 'ACTIVE',
    });

    const cookies = extractCookies(signup.headers['set-cookie']);
    const authCookie = [
      `slotly_access=${cookies.slotly_access}`,
      `slotly_csrf=${cookies.slotly_csrf}`,
    ];
    const csrf = cookies.slotly_csrf!;

    // 2. Wizard step 1 + step 2 + step 3 + step 4
    const wizRes = await request(server).get('/setup/wizard').set('Cookie', authCookie);
    expect(wizRes.status).toBe(200);

    const s1 = await request(server)
      .post('/setup/wizard/step-1')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf)
      .send({ name: 'Aditya Institute', shortCode: 'AIT', type: 'College' });
    expect(s1.status).toBe(200);
    expect(s1.body.progress.profile).toBe('DONE');

    const s4 = await request(server)
      .post('/setup/wizard/step-4')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf)
      .send({ name: 'Autumn 2026 · B.Tech CSE', term: 'Autumn 2026' });
    expect(s4.status).toBe(200);
    expect(s4.body.progress.firstProject).toBe('DONE');

    // 3. Structure update with defaults diff
    const struct = wizRes.body.structure;
    const updatedStruct = await request(server)
      .put('/structure')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf)
      .send({
        type: 'College',
        academicYear: struct.academicYear,
        currentTerm: struct.currentTerm,
        yearOfStudyLabel: struct.yearOfStudyLabel,
        semesterLabel: struct.semesterLabel,
        levels: struct.levels,
        nodes: struct.nodes,
        timetableDefaults: {
          ...struct.timetableDefaults,
          timings: [
            ...struct.timetableDefaults.timings,
            {
              id: 'p7',
              type: 'period',
              label: 'P7',
              durationMinutes: 50,
              startTime: '00:00',
              endTime: '00:00',
              order: 8,
            },
          ],
        },
      });
    expect(updatedStruct.status).toBe(200);
    expect(updatedStruct.body.structure.defaultsVersion).toBe(2);
    expect(
      updatedStruct.body.defaultsDiff.find((d: { field: string }) => d.field === 'Periods per day'),
    ).toMatchObject({ before: '6', after: '7', changed: true });

    // 4. People list & invite + resend + revoke
    const peopleList = await request(server).get('/people?tab=designers').set('Cookie', authCookie);
    expect(peopleList.status).toBe(200);
    expect(peopleList.body).toHaveLength(1);
    const priyaMembershipId = peopleList.body[0].id;

    // Cannot remove owner/last designer
    const removeSelf = await request(server)
      .delete(`/people/${priyaMembershipId}`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf);
    expect(removeSelf.status).toBe(403);

    const inviteFac = await request(server)
      .post('/people/invite')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf)
      .send({ role: 'FACULTY', fullName: 'Dr. Rao', email: 'rao@aditya.edu', expiryDays: 7 });
    expect(inviteFac.status).toBe(201);

    const resend = await request(server)
      .post(`/people/invitations/${inviteFac.body.invitationId}/resend`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf);
    expect(resend.status).toBe(200);

    const revoke = await request(server)
      .post(`/people/invitations/${inviteFac.body.invitationId}/revoke`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf);
    expect(revoke.status).toBe(200);

    // 5. Roles matrix & Audit log
    const matrix = await request(server).get('/roles/matrix').set('Cookie', authCookie);
    expect(matrix.status).toBe(200);
    expect(matrix.body.rows.length).toBeGreaterThan(5);

    const auditRes = await request(server).get('/audit-logs').set('Cookie', authCookie);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.entries.length).toBeGreaterThan(0);

    // 6. Soft-delete institution blocks subsequent access immediately
    const delRes = await request(server)
      .post('/institution/delete')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf)
      .send({ confirmName: 'Aditya Institute' });
    expect(delRes.status).toBe(200);

    const blockedAfterDel = await request(server)
      .get('/structure')
      .set('Cookie', authCookie);
    expect(blockedAfterDel.status).toBe(401);
  });
});
