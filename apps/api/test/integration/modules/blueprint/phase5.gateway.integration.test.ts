import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import type { Redis } from 'ioredis';
import type { MongoClient } from 'mongodb';
import { io as ioClient, type Socket } from 'socket.io-client';
import request from 'supertest';
import { ulid } from 'ulid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestAppModule } from '../../../support/create-test-app.js';
import { FakeLlmProvider } from '../../../support/llm-provider.fake.js';
import { GlobalExceptionFilter } from '../../../../src/shared/common/filters/global-exception.filter.js';
import { REDIS_CLIENT } from '../../../../src/infrastructure/cache/cache.module.js';
import { MONGO_CLIENT } from '../../../../src/infrastructure/database/database.module.js';
import type { UserRepository } from '../../../../src/modules/auth/infrastructure/persistence/repositories/repositories.js';
import { LiveRevocationService } from '../../../../src/modules/auth/infrastructure/cache/revocation.service.js';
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

describe('Phase 5 Integration: /blueprint Socket.IO Gateway, AI Preview & Live Kick', () => {
  let app: INestApplication;
  let mongo: MongoClient;
  let redis: Redis;
  let users: UserRepository;
  let revocation: LiveRevocationService;
  let port: number;

  const dbName = `slotly_p5_test_${ulid()}`;

  beforeAll(async () => {
    process.env.MONGO_URI = `mongodb://localhost:27017/${dbName}?replicaSet=rs0&directConnection=true`;
    process.env.REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';
    process.env.JWT_ACCESS_SECRET = 'integration-access-secret-32-chars-min';
    process.env.JWT_REFRESH_SECRET = 'integration-refresh-secret-32-chars-min';

    app = await NestFactory.create(
      createTestAppModule({ llmProvider: new FakeLlmProvider() }),
      { logger: false },
    );
    app.use(cookieParser());
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.listen(0);

    const address = app.getHttpServer().address() as { port: number };
    port = address.port;

    mongo = app.get(MONGO_CLIENT);
    redis = app.get(REDIS_CLIENT);
    users = app.get(USER_REPO);
    revocation = app.get(LiveRevocationService);
    await redis.flushdb();
  });

  afterAll(async () => {
    await mongo.db().dropDatabase();
    await mongo.close();
    await redis.quit();
    await app.close();
  });

  it('syncs ops across two sockets, replays missed ops, handles AI preview/reject/accept, and disconnects on kick', async () => {
    const server = app.getHttpServer();

    const signup = await request(server).post('/auth/signup').send({
      fullName: 'Priya R.',
      institutionName: 'Aditya Institute',
      email: 'priya@p5.edu',
      password: 'Password1',
      acceptTerms: true,
    });
    const userId = signup.body.userId;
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

    const projRes = await request(server)
      .post('/projects')
      .set('Cookie', authCookie)
      .set('X-CSRF-Token', csrf)
      .send({ name: 'Autumn 2026', term: 'Autumn 2026', startFrom: 'blank' });
    const blueprintId = projRes.body.blueprintId;

    const connectClient = () =>
      new Promise<Socket>((resolve, reject) => {
        const s = ioClient(`http://localhost:${port}/blueprint`, {
          transports: ['websocket'],
          auth: { token: cookies.slotly_access },
        });
        s.on('connect', () => resolve(s));
        s.on('connect_error', reject);
      });

    const clientA = await connectClient();
    const clientB = await connectClient();

    // Join both
    await new Promise<void>((resolve) => {
      clientA.emit('bp:join', { blueprintId, lastRev: -1 }, (ack: { ok: boolean }) => {
        expect(ack.ok).toBe(true);
        resolve();
      });
    });
    await new Promise<void>((resolve) => {
      clientB.emit('bp:join', { blueprintId, lastRev: -1 }, (ack: { ok: boolean }) => {
        expect(ack.ok).toBe(true);
        resolve();
      });
    });

    // Client B listens for broadcast from Client A
    const broadcastPromise = new Promise<{ rev: number }>((resolve) => {
      clientB.once('bp:ops', resolve);
    });

    const ackA = await new Promise<{ ok: boolean; rev: number }>((resolve) => {
      clientA.emit(
        'bp:ops',
        {
          blueprintId,
          baseRev: 0,
          ops: [
            {
              opId: 'ws_op_1',
              schemaVersion: 1,
              type: 'addSection',
              sectionId: 'sec_cse_a',
              name: 'CSE-A',
              strength: 62,
            },
          ],
        },
        resolve,
      );
    });
    expect(ackA.ok).toBe(true);
    expect(ackA.rev).toBe(1);

    const bEvt = await broadcastPromise;
    expect(bEvt.rev).toBe(1);

    // Gap resync from lastRev=0 returns 1 missed op
    const resyncAck = await new Promise<{ mode: string; ops: unknown[] }>((resolve) => {
      clientB.emit('bp:join', { blueprintId, lastRev: 0 }, resolve);
    });
    expect(resyncAck.mode).toBe('ops');
    expect(resyncAck.ops).toHaveLength(1);

    // Stale rev fails
    const staleAck = await new Promise<{ ok: boolean; error: string }>((resolve) => {
      clientA.emit(
        'bp:ops',
        {
          blueprintId,
          baseRev: 0,
          ops: [
            {
              opId: 'ws_stale',
              schemaVersion: 1,
              type: 'setStrength',
              sectionId: 'sec_cse_a',
              strength: 65,
            },
          ],
        },
        resolve,
      );
    });
    expect(staleAck.ok).toBe(false);
    expect(staleAck.error).toBe('STALE_REV');

    // AI Prompt -> Preview -> Reject (no rev change) -> Prompt -> Accept (rev increments)
    const preview1 = await new Promise<{ ok: boolean; proposal: { proposalId: string; ops: unknown[] } }>(
      (resolve) => {
        clientA.emit('ai:prompt', { blueprintId, prompt: 'Create three sections' }, resolve);
      },
    );
    expect(preview1.ok).toBe(true);
    expect(preview1.proposal.ops).toHaveLength(3);

    await new Promise<void>((resolve) => {
      clientA.emit(
        'ai:reject',
        { blueprintId, proposalId: preview1.proposal.proposalId },
        () => resolve(),
      );
    });

    const acceptAck = await new Promise<{ ok: boolean; rev: number }>((resolve) => {
      clientA.emit(
        'ai:accept',
        {
          blueprintId,
          proposalId: preview1.proposal.proposalId,
          baseRev: 1,
          ops: preview1.proposal.ops,
        },
        resolve,
      );
    });
    expect(acceptAck.ok).toBe(true);
    expect(acceptAck.rev).toBe(4);

    // Live suspension kick disconnects clientA
    const disconnected = new Promise<void>((resolve) => {
      clientA.once('disconnect', () => resolve());
    });
    await revocation.revokeUserAccess(userId, 'suspended');
    await disconnected;

    clientB.disconnect();
  });
});
