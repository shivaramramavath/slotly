import type { WorkerConfig } from '@slotly/config';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { MongoClient } from 'mongodb';
import { registerGracefulShutdown } from './bootstrap/lifecycle.js';
import { createWorkerLogger } from './common/logger.js';
import { startHealthServer, WorkerMetricsRegistry } from './health/health.server.js';
import { createAnalyticsRollupProcessor } from './processors/analytics/rollup.processor.js';
import { createCacheProcessor } from './processors/cache/cache.processor.js';
import { createCronProcessor } from './processors/cron/cron.processor.js';
import { createEmailProcessor } from './processors/email/email.processor.js';
import { createExportProcessor } from './processors/export/export.processor.js';
import { createGenerationProcessor } from './processors/generation/generation.processor.js';
import { createImportProcessor } from './processors/import/import.processor.js';
import { createMaintenanceProcessor } from './processors/maintenance/maintenance.processor.js';
import { createDigestProcessor } from './processors/notifications/digest.processor.js';
import { pollAndRelayOutboxOnce } from './processors/outbox/outbox-relay.handler.js';
import { createOutboxRelayProcessor } from './processors/outbox/outbox-relay.processor.js';
import { createPublishProjectionProcessor } from './processors/publish/publish-projection.processor.js';
import { createReconcileProcessor } from './processors/reconcile/reconcile.processor.js';
import { buildQueueRegistry } from './queues/queue.registry.js';
import { registerJobSchedulers } from './schedulers/schedule.catalog.js';

export async function startWorker(cfg: WorkerConfig) {
  const logger = createWorkerLogger(cfg.app.logLevel);
  const metrics = new WorkerMetricsRegistry();

  const redisUrl = new URL(cfg.redis.url);
  const connection = {
    host: redisUrl.hostname,
    port: Number(redisUrl.port || 6379),
  };

  const mongoClient = new MongoClient(cfg.database.mongoUri);
  await mongoClient.connect().catch((err) => {
    logger.warn({ err }, 'MongoDB not immediately reachable on worker startup');
  });

  const registry = buildQueueRegistry(cfg.queue);
  const emailQueue = new Queue(registry.email!.name, { connection });
  const cronQueue = new Queue(registry.cron!.name, { connection });
  const pubRedis = new Redis(cfg.redis.url, { maxRetriesPerRequest: null });

  await registerJobSchedulers(cronQueue, cfg.queue);

  const pairs = [
    createEmailProcessor({
      def: registry.email!,
      connection,
      mongoClient,
      cfg: cfg.mail,
      logger,
      metrics,
    }),
    createGenerationProcessor({
      def: registry.generation!,
      connection,
      mongoClient,
      pubRedis,
      cfg,
      logger,
      metrics,
    }),
    createImportProcessor({
      def: registry.import!,
      connection,
      mongoClient,
      logger,
      metrics,
    }),
    createExportProcessor({
      def: registry.export!,
      connection,
      mongoClient,
      logger,
      metrics,
    }),
    createOutboxRelayProcessor({
      def: registry.outbox!,
      connection,
      mongoClient,
      emailQueue,
      emailDefaultOptions: registry.email!.defaultJobOptions,
      logger,
      metrics,
    }),
    createPublishProjectionProcessor({
      def: registry.publish!,
      connection,
      mongoClient,
      logger,
      metrics,
    }),
    createCacheProcessor({
      def: registry.cache!,
      connection,
      mongoClient,
      logger,
      metrics,
    }),
    createAnalyticsRollupProcessor({
      def: registry.analytics!,
      connection,
      mongoClient,
      logger,
      metrics,
    }),
    createDigestProcessor({
      def: registry.notifications!,
      connection,
      mongoClient,
      logger,
      metrics,
    }),
    createMaintenanceProcessor({
      def: registry.maintenance!,
      connection,
      mongoClient,
      logger,
      metrics,
    }),
    createReconcileProcessor({
      def: registry.reconcile!,
      connection,
      mongoClient,
      logger,
      metrics,
    }),
    createCronProcessor({
      def: registry.cron!,
      connection,
      mongoClient,
      logger,
      metrics,
    }),
  ];

  const outboxTimer = setInterval(() => {
    void pollAndRelayOutboxOnce({
      db: mongoClient.db(),
      emailQueue,
      defaultJobOptions: registry.email!.defaultJobOptions,
    }).catch(() => undefined);
  }, cfg.queue.outboxPollIntervalMs);

  const healthServer = startHealthServer({
    port: cfg.queue.workerHealthPort,
    mongoClient,
    redis: pubRedis,
    metrics,
    logger,
  });

  const shutdown = registerGracefulShutdown({
    workers: pairs.map((p) => p.worker),
    queues: [emailQueue, cronQueue, ...pairs.map((p) => p.dlq)],
    timers: [outboxTimer],
    pubRedis,
    mongoClient,
    healthServer,
    logger,
  });

  logger.info({ queues: Object.keys(registry) }, 'Slotly worker started');
  return { shutdown, metrics, registry };
}
