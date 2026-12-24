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
import { StructureService } from '../../../../src/modules/structure/application/services/structure.service.js';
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

describe('Phase 4 Integration: Projects, Snapshots, Ops Engine, Validation & Templates', () => {
  let app: INestApplication;
  let mongo: MongoClient;
  let redis: Redis;
  let users: UserRepository;

  const dbName = `slotly_p4_test_${ulid()}`;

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

  it('creates project+snapshot atomically, handles ops/STALE_REV/undo/redo, validates, updates snapshot, and saves template', async () => {
    const server = app.getHttpServer();

    const signup = await request(server).post('/auth/signup').send({
      fullName: 'Priya R.',
      institutionName: 'Aditya Institute',
      email: 'priya@p4.edu',
      password: 'Password1',
      acceptTerms: true,
    });
    await users.updateFields(signup.body.userId, {
      emailVerifiedAt: new Date(),
      accountStatus: 'ACTIVE',
    });
    const cookies = extractCookies(signup.headers['set-cookie']);
    const authCookie = [
      `slotly_access=${cookies.slotly_access}`,
      `slotly_csrf=${cookies.slotly_csrf}`,
    ];
    const csrf = cookies.slotly_csrf!;

    // 1. Seed a subject & faculty in Resource Library
    const subRes = await request(server)
      .post('/resources/subject')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf)
      .send({
        name: 'DBMS',
        code: 'CS-301',
        department: 'CSE',
        type: 'theory',
        periodsPerWeek: 4,
        consecutivePeriods: 1,
        sessionsPerWeek: 4,
      });
    expect(subRes.status).toBe(201);
    const subId = subRes.body._id;

    const facRes = await request(server)
      .post('/resources/faculty')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf)
      .send({
        facultyId: 'FAC-0112',
        name: 'Dr. Rao',
        email: 'rao@p4.edu',
        department: 'CSE',
        designation: 'Associate Professor',
        qualifiedSubjectIds: [subId],
        workload: { minPeriods: 10, maxPeriods: 20 },
      });
    expect(facRes.status).toBe(201);
    const facId = facRes.body._id;

    // Seed structure nodes for this test institution
    await app.get(StructureService).getOrCreate(signup.body.institutionId, 'College');
    await mongo.db().collection('institution_structures').updateOne(
      { institutionId: signup.body.institutionId },
      {
        $set: {
          nodes: [
            { id: 'dept_cse', parentId: null, levelKey: 'department', name: 'Computer Science (CSE)', code: 'CSE' },
            { id: 'prog_btech', parentId: 'dept_cse', levelKey: 'program', name: 'B.Tech' },
            { id: 'sec_cse_a', parentId: 'prog_btech', levelKey: 'section', name: 'CSE-A', strength: 62 },
          ],
        },
      },
    );

    // 2. Create project -> atomic snapshot v1 + blueprint rev 0
    const projRes = await request(server)
      .post('/projects')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf)
      .send({
        name: 'Autumn 2026 · B.Tech CSE',
        term: 'Autumn 2026',
        department: 'CSE',
        startFrom: 'structure',
      });
    expect(projRes.status).toBe(201);
    const projectId = projRes.body._id;
    const blueprintId = projRes.body.blueprintId;

    // 3. Submit blueprint ops + STALE_REV check + undo/redo
    const opRes1 = await request(server)
      .post(`/blueprints/${blueprintId}/ops`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf)
      .send({
        baseRev: 0,
        ops: [
          {
            opId: 'op_add_sub_1',
            schemaVersion: 1,
            type: 'addSubject',
            subjectId: subId,
            code: 'CS-301',
            name: 'DBMS',
            periodsPerWeek: 4,
            consecutivePeriods: 1,
            isRequired: true,
          },
        ],
      });
    expect(opRes1.status).toBe(200);
    expect(opRes1.body.rev).toBe(1);

    // Stale baseRev=0 -> 409 STALE_REV
    const staleRes = await request(server)
      .post(`/blueprints/${blueprintId}/ops`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf)
      .send({
        baseRev: 0,
        ops: [
          {
            opId: 'op_stale',
            schemaVersion: 1,
            type: 'assignFaculty',
            subjectId: subId,
            facultyId: facId,
          },
        ],
      });
    expect(staleRes.status).toBe(409);
    expect(staleRes.body.code).toBe('STALE_REV');

    // Validate before assigning faculty -> blocked
    const valBlocked = await request(server)
      .post(`/blueprints/${blueprintId}/validate`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf);
    expect(valBlocked.status).toBe(200);
    expect(valBlocked.body.report.valid).toBe(false);

    // Auto-assign proposes Dr. Rao
    const autoRes = await request(server)
      .post(`/blueprints/${blueprintId}/auto-assign`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf);
    expect(autoRes.status).toBe(200);
    expect(autoRes.body.proposals[0].facultyId).toBe(facId);

    // Apply faculty assignment
    const opRes2 = await request(server)
      .post(`/blueprints/${blueprintId}/ops`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf)
      .send({
        baseRev: 1,
        ops: [
          {
            opId: 'op_assign_fac',
            schemaVersion: 1,
            type: 'assignFaculty',
            subjectId: subId,
            facultyId: facId,
            source: 'auto',
          },
        ],
      });
    expect(opRes2.status).toBe(200);
    expect(opRes2.body.rev).toBe(2);

    // Validate again -> ready (0 blocking)
    const valReady = await request(server)
      .post(`/blueprints/${blueprintId}/validate`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf);
    expect(valReady.status).toBe(200);
    expect(valReady.body.report.valid).toBe(true);

    // Undo then redo
    const undoRes = await request(server)
      .post(`/blueprints/${blueprintId}/undo`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf);
    expect(undoRes.status).toBe(200);
    expect(undoRes.body.state.subjects[0].assignedFacultyId).toBeNull();

    const redoRes = await request(server)
      .post(`/blueprints/${blueprintId}/redo`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf);
    expect(redoRes.status).toBe(200);
    expect(redoRes.body.state.subjects[0].assignedFacultyId).toBe(facId);

    // 4. Changing institution structure defaults marks project UPDATED, Apply creates snapshot v2
    const structGet = await request(server).get('/structure').set('Cookie', authCookie);
    const s = structGet.body;
    await request(server)
      .put('/structure')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf)
      .send({
        type: s.type,
        academicYear: s.academicYear,
        currentTerm: s.currentTerm,
        yearOfStudyLabel: s.yearOfStudyLabel,
        semesterLabel: s.semesterLabel,
        levels: s.levels,
        nodes: s.nodes,
        timetableDefaults: {
          ...s.timetableDefaults,
          timings: [
            ...s.timetableDefaults.timings,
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

    const projAfterStruct = await request(server)
      .get(`/projects/${projectId}`)
      .set('Cookie', authCookie);
    expect(projAfterStruct.body.defaultsUpdated).toBe(true);

    const snapUpdate = await request(server)
      .post(`/projects/${projectId}/snapshot-update`)
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf);
    expect(snapUpdate.status).toBe(200);
    expect(snapUpdate.body.snapshot.snapshotVersion).toBe(2);

    // 5. Save as template & list
    const tplRes = await request(server)
      .post('/templates')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf)
      .send({
        projectId,
        name: 'Aditya CSE standard',
        visibility: 'private',
        includeResourceAssignments: false,
      });
    expect(tplRes.status).toBe(201);
    expect(tplRes.body.blueprintTemplate.subjects[0].assignedFacultyId).toBeNull();
  });
});
