import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseWorkerConfig } from '@slotly/config';
import { Queue } from 'bullmq';
import { MongoClient } from 'mongodb';
import { registerJobSchedulers } from './schedulers/schedule.catalog.js';
import { startWorker } from './worker.js';

const MONGO_URI = 'mongodb://127.0.0.1:27017/slotly_worker_test';
const REDIS_URL = 'redis://127.0.0.1:6379';
const HEALTH_PORT = 19091;

describe('worker integration (Mongo + Redis)', () => {
  let shutdown: (() => Promise<void>) | undefined;
  let mongoClient: MongoClient;

  beforeAll(async () => {
    mongoClient = new MongoClient(MONGO_URI);
    await mongoClient.connect();
    await mongoClient.db().collection('outbox').deleteMany({});
    await mongoClient.db().collection('email_log').deleteMany({});

    const cfg = parseWorkerConfig({
      NODE_ENV: 'test',
      MONGO_URI,
      REDIS_URL,
      WORKER_HEALTH_PORT: String(HEALTH_PORT),
      OUTBOX_POLL_INTERVAL_MS: '150',
      MAIL_TRANSPORT: 'smtp',
      QUEUE_EMAIL_NAME: 'email-worker-int-test',
      QUEUE_CRON_NAME: 'cron-worker-int-test',
    });

    const runtime = await startWorker(cfg);
    shutdown = runtime.shutdown;
  }, 20000);

  afterAll(async () => {
    if (shutdown) await shutdown();
    await mongoClient.close();
  }, 20000);

  it('serves /healthz, /readyz, and /metrics', async () => {
    const health = await fetch(`http://127.0.0.1:${HEALTH_PORT}/healthz`);
    expect(health.status).toBe(200);
    const ready = await fetch(`http://127.0.0.1:${HEALTH_PORT}/readyz`);
    expect(ready.status).toBe(200);
    const metrics = await fetch(`http://127.0.0.1:${HEALTH_PORT}/metrics`);
    expect(metrics.status).toBe(200);
    const body = await metrics.text();
    expect(body).toContain('slotly_worker_jobs_processed_total');
  });

  it('relays outbox email.send to BullMQ email worker and updates email_log to sent', async () => {
    await mongoClient.db().collection<{ _id: string } & Record<string, unknown>>('outbox').insertOne({
      _id: 'out_int_1',
      institutionId: 'inst_int_1',
      topic: 'email.send',
      status: 'PENDING',
      nextAttemptAt: new Date(Date.now() - 1000),
      attempts: 0,
      payload: {
        to: 'integration@slotly.test',
        templateKey: 'welcome',
        params: { name: 'Tester' },
      },
    });

    let sentDoc: Record<string, unknown> | null = null;
    for (let i = 0; i < 30; i++) {
      sentDoc = await mongoClient
        .db()
        .collection('email_log')
        .findOne({ to: 'integration@slotly.test', status: 'sent' });
      if (sentDoc) break;
      await new Promise((r) => setTimeout(r, 200));
    }

    expect(sentDoc).not.toBeNull();
    expect(sentDoc?.status).toBe('sent');
  }, 15000);

  it('upserts job schedulers idempotently without duplicating across workers', async () => {
    const cfg = parseWorkerConfig({ MONGO_URI, REDIS_URL });
    const cronQueue = new Queue(cfg.queue.cronQueue, {
      connection: { host: '127.0.0.1', port: 6379 },
    });
    await registerJobSchedulers(cronQueue, cfg.queue);
    await registerJobSchedulers(cronQueue, cfg.queue);
    const schedulers = await cronQueue.getJobSchedulers();
    const keys = schedulers.map((s) => s.key);
    expect(keys.length).toBeGreaterThanOrEqual(4);
    expect(new Set(keys).size).toBe(keys.length);
    await cronQueue.close();
  });
});
