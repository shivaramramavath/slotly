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

describe('Phase 3 Integration: Resource Library, Availability, CAS & 142-row CSV Import', () => {
  let app: INestApplication;
  let mongo: MongoClient;
  let redis: Redis;
  let users: UserRepository;

  const dbName = `slotly_p3_test_${ulid()}`;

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

  async function createAuthenticatedInstitution(email: string, instName: string) {
    const server = app.getHttpServer();
    const signup = await request(server).post('/auth/signup').send({
      fullName: 'Designer',
      institutionName: instName,
      email,
      password: 'Password1',
      acceptTerms: true,
    });
    await users.updateFields(signup.body.userId, {
      emailVerifiedAt: new Date(),
      accountStatus: 'ACTIVE',
    });
    const cookies = extractCookies(signup.headers['set-cookie']);
    return {
      cookies: [`slotly_access=${cookies.slotly_access}`, `slotly_csrf=${cookies.slotly_csrf}`],
      csrf: cookies.slotly_csrf!,
    };
  }

  it('enforces resource domain rules, wrong-tenant isolation, CAS conflicts, and archive/restore/delete', async () => {
    const server = app.getHttpServer();
    const instA = await createAuthenticatedInstitution('a@p3.edu', 'Aditya Institute');
    const instB = await createAuthenticatedInstitution('b@p3.edu', 'Other Institute');

    // 1. Create Faculty + duplicate Faculty ID rejection
    const facRes = await request(server)
      .post('/resources/faculty')
      .set('Cookie', instA.cookies)
      .set('X-CSRF-Token', instA.csrf)
      .send({
        facultyId: 'FAC-0112',
        name: 'Dr. Anand Rao',
        email: 'rao@aditya.edu',
        department: 'CSE',
        designation: 'Associate Professor',
        workload: { minPeriods: 10, maxPeriods: 20 },
      });
    expect(facRes.status).toBe(201);
    const facId = facRes.body._id;

    const dupFac = await request(server)
      .post('/resources/faculty')
      .set('Cookie', instA.cookies)
      .set('X-CSRF-Token', instA.csrf)
      .send({
        facultyId: 'FAC-0112',
        name: 'Duplicate',
        email: 'dup@aditya.edu',
        department: 'CSE',
        designation: 'Prof',
        workload: { maxPeriods: 20 },
      });
    expect(dupFac.status).toBe(409);

    // 2. Wrong-tenant isolation: Inst B gets 404 on Inst A's faculty
    const crossGet = await request(server)
      .get(`/resources/faculty/${facId}`)
      .set('Cookie', instB.cookies);
    expect(crossGet.status).toBe(404);

    // 3. Availability CAS: valid update bumps v=2, stale v=1 returns 409 STALE_REV
    const availOk = await request(server)
      .put(`/resources/faculty/${facId}/availability`)
      .set('Cookie', instA.cookies)
      .set('X-CSRF-Token', instA.csrf)
      .send({ unavailableCells: [{ day: 'Wed', slotId: 'p1' }], expectedV: 1 });
    expect(availOk.status).toBe(200);
    expect(availOk.body.v).toBe(2);

    const availStale = await request(server)
      .put(`/resources/faculty/${facId}/availability`)
      .set('Cookie', instA.cookies)
      .set('X-CSRF-Token', instA.csrf)
      .send({ unavailableCells: [], expectedV: 1 });
    expect(availStale.status).toBe(409);
    expect(availStale.body.code).toBe('STALE_REV');

    // 4. Faculty room cannot be fixed classroom
    const badRoom = await request(server)
      .post('/resources/room')
      .set('Cookie', instA.cookies)
      .set('X-CSRF-Token', instA.csrf)
      .send({
        name: 'Staff Room 2',
        number: 'C-F02',
        building: 'CSE Block',
        floor: 'F2',
        capacity: 12,
        type: 'faculty_room',
        fixedForSectionId: 'sec_cse_a',
      });
    expect(badRoom.status).toBe(400);
    expect(badRoom.body.code).toBe('FACULTY_ROOM_TEACHING_FORBIDDEN');

    // 5. Archive & Restore & Hard Delete
    const arch = await request(server)
      .post(`/resources/faculty/${facId}/archive`)
      .set('Cookie', instA.cookies)
      .set('X-CSRF-Token', instA.csrf);
    expect(arch.status).toBe(200);

    const rest = await request(server)
      .post(`/resources/faculty/${facId}/restore`)
      .set('Cookie', instA.cookies)
      .set('X-CSRF-Token', instA.csrf);
    expect(rest.status).toBe(200);
    expect(rest.body.checks.length).toBeGreaterThan(0);

    const del = await request(server)
      .delete(`/resources/faculty/${facId}`)
      .set('Cookie', instA.cookies)
      .set('X-CSRF-Token', instA.csrf);
    expect(del.status).toBe(200);
  });

  it('round-trips a 142-row CSV import with exact counts (134 imported, 0 updated, 2 skipped, 6 failed) idempotently', async () => {
    const server = app.getHttpServer();
    const inst = await createAuthenticatedInstitution('imp@p3.edu', 'Import Inst');

    const lines: string[] = ['Faculty ID,Name,Email,Department,Designation'];
    // 134 valid rows
    for (let i = 1; i <= 134; i += 1) {
      lines.push(`FAC-${1000 + i},Faculty ${i},f${i}@aditya.edu,CSE,Assistant Professor`);
    }
    // 2 duplicate rows
    lines.push('FAC-1001,Dup 1,dup1@aditya.edu,CSE,Prof');
    lines.push('FAC-1002,Dup 2,dup2@aditya.edu,CSE,Prof');
    // 6 error rows (invalid email / missing dept)
    for (let e = 1; e <= 6; e += 1) {
      lines.push(`FAC-900${e},Bad ${e},not-an-email,CSE,Prof`);
    }

    const stageRes = await request(server)
      .post('/resources/import/stage')
      .set('Cookie', inst.cookies)
      .set('X-CSRF-Token', inst.csrf)
      .send({
        kind: 'faculty',
        mode: 'add_new_only',
        fileName: 'faculty_142.csv',
        csvText: lines.join('\n'),
      });
    expect(stageRes.status).toBe(201);
    expect(stageRes.body.job.counts.total).toBe(142);

    const execRes = await request(server)
      .post('/resources/import/execute')
      .set('Cookie', inst.cookies)
      .set('X-CSRF-Token', inst.csrf)
      .send({ importId: stageRes.body.job._id });
    expect(execRes.status).toBe(200);
    expect(execRes.body.job.counts).toMatchObject({
      imported: 134,
      updated: 0,
      skipped: 2,
      failed: 6,
    });

    // Idempotent second call does not duplicate
    const execAgain = await request(server)
      .post('/resources/import/execute')
      .set('Cookie', inst.cookies)
      .set('X-CSRF-Token', inst.csrf)
      .send({ importId: stageRes.body.job._id });
    expect(execAgain.status).toBe(200);
    expect(execAgain.body.job.counts.imported).toBe(134);
  });
});
