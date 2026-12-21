import type { ConnectionOptions } from 'bullmq';
import type { MongoClient } from 'mongodb';
import type { Logger } from 'pino';
import type { WorkerMetricsRegistry } from '../../health/health.server.js';
import type { QueueDefinition } from '../../queues/queue.registry.js';
import { createQueueWorker } from '../base.processor.js';

export function createCacheProcessor(deps: {
  def: QueueDefinition;
  connection: ConnectionOptions;
  mongoClient: MongoClient;
  logger: Logger;
  metrics: WorkerMetricsRegistry;
}) {
  return createQueueWorker<{ institutionId?: string; userId?: string; action?: string }>({
    def: deps.def,
    connection: deps.connection,
    logger: deps.logger,
    metrics: deps.metrics,
    handle: async ({ job, log }) => {
      const db = deps.mongoClient.db();
      if (job.name === 'write-behind-flush' && job.data.userId) {
        await db
          .collection<{ _id: string }>('users')
          .updateOne({ _id: job.data.userId }, { $set: { lastSeenAt: new Date() } });
      }
      log.debug({ jobName: job.name }, 'Processed cache job');
    },
  });
}
