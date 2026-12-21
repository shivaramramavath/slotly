import type { WorkerConfig } from '@slotly/config';
import type { ConnectionOptions } from 'bullmq';
import type { Redis } from 'ioredis';
import type { MongoClient } from 'mongodb';
import type { Logger } from 'pino';
import type { WorkerMetricsRegistry } from '../../health/health.server.js';
import type { QueueDefinition } from '../../queues/queue.registry.js';
import { createQueueWorker } from '../base.processor.js';
import { handleGenerationJob, type GenerationJobPayload } from './generation.handler.js';

export function createGenerationProcessor(deps: {
  def: QueueDefinition;
  connection: ConnectionOptions;
  mongoClient: MongoClient;
  pubRedis: Redis;
  cfg: Pick<WorkerConfig, 'solver' | 'redis'>;
  logger: Logger;
  metrics: WorkerMetricsRegistry;
}) {
  return createQueueWorker<GenerationJobPayload>({
    def: deps.def,
    connection: deps.connection,
    logger: deps.logger,
    metrics: deps.metrics,
    handle: async ({ job }) => {
      await handleGenerationJob({
        db: deps.mongoClient.db(),
        pubRedis: deps.pubRedis,
        solverUrl: deps.cfg.solver.url,
        redisUrl: deps.cfg.redis.url,
        payload: job.data,
      });
    },
  });
}
