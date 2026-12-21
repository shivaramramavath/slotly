import type { Queue, Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { MongoClient } from 'mongodb';
import type { Server } from 'node:http';
import type { Logger } from 'pino';

export interface WorkerRuntimeResources {
  workers: Worker[];
  queues: Queue[];
  timers: NodeJS.Timeout[];
  pubRedis: Redis;
  mongoClient: MongoClient;
  healthServer?: Server;
  logger: Logger;
}

export function registerGracefulShutdown(resources: WorkerRuntimeResources): () => Promise<void> {
  let shuttingDown = false;

  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    resources.logger.info('Shutting down worker gracefully...');

    for (const timer of resources.timers) {
      clearInterval(timer);
    }

    await Promise.allSettled(resources.workers.map((w) => w.close()));
    await Promise.allSettled(resources.queues.map((q) => q.close()));

    if (resources.healthServer) {
      await new Promise<void>((resolve) => resources.healthServer!.close(() => resolve()));
    }

    await resources.pubRedis.quit().catch(() => undefined);
    await resources.mongoClient.close().catch(() => undefined);
    resources.logger.info('Worker shutdown complete.');
  };

  process.on('SIGINT', () => {
    void shutdown().finally(() => process.exit(0));
  });
  process.on('SIGTERM', () => {
    void shutdown().finally(() => process.exit(0));
  });

  return shutdown;
}
