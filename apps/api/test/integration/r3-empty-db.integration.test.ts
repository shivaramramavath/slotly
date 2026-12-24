import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import type { MongoClient } from 'mongodb';
import request from 'supertest';
import { ulid } from 'ulid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { hashPassword, signAccessToken } from '../../src/modules/auth/index.js';
import { AUTH_TOKENS, type IUserRepository } from '../../src/modules/auth/index.js';
import { MONGO_CLIENT } from '../../src/infrastructure/database/database.module.js';
import { GlobalExceptionFilter } from '../../src/shared/common/filters/global-exception.filter.js';

const ACCESS_SECRET = 'empty-db-integration-secret-32-chars';

describe('R3 Empty-DB Role Walk: returns empty collections or 403, never invented data', () => {
  let app: INestApplication;
  let mongo: MongoClient;
  let instId = '';
  const tokens: Record<string, string> = {};

  beforeAll(async () => {
    const dbName = `slotly_r3_empty_${ulid()}`;
    process.env.MONGO_URI = `mongodb://127.0.0.1:27017/${dbName}?replicaSet=rs0&directConnection=true`;
    process.env.REDIS_URL = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';
    process.env.JWT_ACCESS_SECRET = ACCESS_SECRET;

    app = await NestFactory.create(AppModule, { logger: false });
    app.use(cookieParser());
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();

    mongo = app.get(MONGO_CLIENT);
    await mongo.db().dropDatabase();

    const users = app.get<IUserRepository>(AUTH_TOKENS.USER_REPO);
    const pwHash = await hashPassword('Password123!');
    instId = `inst_empty_${ulid()}`;
    const now = new Date();

    await mongo.db().collection('institutions').insertOne({
      _id: instId,
      name: 'Empty Institution',
      shortCode: 'EMPTY',
      type: 'College',
      status: 'ACTIVE',
      ownerUserId: 'u_designer',
      timezone: 'Asia/Kolkata',
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    } as never);

    for (const role of ['DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER', 'SUPER_ADMIN'] as const) {
      const uid = `u_${role.toLowerCase()}`;
      const isSa = role === 'SUPER_ADMIN';
      await users.insert({
        email: `${role.toLowerCase()}@empty.edu`,
        fullName: role,
        passwordHash: pwHash,
        googleId: null,
        emailVerifiedAt: now,
        accountStatus: 'ACTIVE',
        platformRole: isSa ? 'SUPER_ADMIN' : null,
        permVersion: 1,
        twoFactor: { enabled: false },
        locale: 'en-IN',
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
      });
      const inserted = await users.findByEmail(`${role.toLowerCase()}@empty.edu`);
      const realUid = inserted?._id ?? uid;

      await mongo.db().collection('sessions').insertOne({
        _id: `sess_${role}`,
        userId: realUid,
        familyId: `fam_${role}`,
        refreshTokenHash: `rt_${role}`,
        institutionId: isSa ? null : instId,
        userAgent: 'vitest',
        ip: '127.0.0.1',
        expiresAt: new Date(Date.now() + 3600_000),
        revokedAt: null,
        createdAt: now,
        lastSeenAt: now,
      } as never);

      if (!isSa) {
        await mongo.db().collection('memberships').insertOne({
          _id: `mem_${role}`,
          institutionId: instId,
          userId: realUid,
          role,
          status: 'ACTIVE',
          isOwner: role === 'DESIGNER',
          v: 1,
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        } as never);
      }

      tokens[role] = await signAccessToken(
        {
          sub: realUid,
          email: `${role.toLowerCase()}@empty.edu`,
          sid: `sess_${role}`,
          inst: isSa ? null : instId,
          role,
          prole: isSa ? 'SUPER_ADMIN' : null,
          pv: 1,
        },
        ACCESS_SECRET,
      );
    }
  });

  afterAll(async () => {
    await mongo?.db().dropDatabase();
    await app?.close();
  });

  it('returns empty arrays/zero stats for Designer and proper 403 for restricted roles on empty DB', async () => {
    const server = app.getHttpServer();

    const projRes = await request(server)
      .get('/projects')
      .set('Authorization', `Bearer ${tokens.DESIGNER}`);
    expect(projRes.status).toBe(200);
    expect(projRes.body.projects ?? projRes.body.items ?? []).toEqual([]);

    const facRes = await request(server)
      .get('/resources/faculty')
      .set('Authorization', `Bearer ${tokens.DESIGNER}`);
    expect(facRes.status).toBe(200);
    expect(facRes.body.items ?? []).toEqual([]);

    const notifRes = await request(server)
      .get('/notifications')
      .set('Authorization', `Bearer ${tokens.DESIGNER}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.items ?? []).toEqual([]);

    const stuLive = await request(server)
      .get('/live/student')
      .set('Authorization', `Bearer ${tokens.STUDENT}`);
    expect(stuLive.status).toBe(200);
    expect(stuLive.body.projects).toEqual([]);

    const saProj = await request(server)
      .get('/projects')
      .set('Authorization', `Bearer ${tokens.SUPER_ADMIN}`);
    expect(saProj.status).toBe(403);
  });
});
