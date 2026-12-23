import type { WorkerConfig } from '@slotly/config';
import { SolverThreadPool } from '@slotly/solver';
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
  const pool = new SolverThreadPool({
    poolSize: deps.cfg.solver.poolSize,
    maxQueueSize: deps.cfg.solver.maxQueueSize,
    maxPerInstitution: deps.cfg.solver.maxPerInstitution,
    workerMaxMemoryMb: deps.cfg.solver.workerMaxMemoryMb,
  });

  const created = createQueueWorker<GenerationJobPayload>({
    def: deps.def,
    connection: deps.connection,
    logger: deps.logger,
    metrics: deps.metrics,
    handle: async ({ job }) => {
      await handleGenerationJob({
        db: deps.mongoClient.db(),
        pubRedis: deps.pubRedis,
        solverPool: pool,
        redisUrl: deps.cfg.redis.url,
        payload: job.data,
      });
    },
  });

  const origClose = created.worker.close.bind(created.worker);
  created.worker.close = async (force?: boolean) => {
    await origClose(force);
    await pool.shutdown();
  };

  return created;
}
