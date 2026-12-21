import type { ConnectionOptions } from 'bullmq';
import type { MongoClient } from 'mongodb';
import type { Logger } from 'pino';
import type { WorkerMetricsRegistry } from '../../health/health.server.js';
import type { QueueDefinition } from '../../queues/queue.registry.js';
import { createQueueWorker } from '../base.processor.js';
import { handleReconcileJob } from './reconcile.handler.js';

export function createReconcileProcessor(deps: {
  def: QueueDefinition;
  connection: ConnectionOptions;
  mongoClient: MongoClient;
  logger: Logger;
  metrics: WorkerMetricsRegistry;
}) {
  return createQueueWorker<Record<string, unknown>>({
    def: deps.def,
    connection: deps.connection,
    logger: deps.logger,
    metrics: deps.metrics,
    handle: async ({ job, log }) => {
      await handleReconcileJob({
        db: deps.mongoClient.db(),
        jobName: job.name,
        logger: log,
      });
    },
  });
}
