import type { ConnectionOptions } from 'bullmq';
import type { MongoClient } from 'mongodb';
import type { Logger } from 'pino';
import type { WorkerMetricsRegistry } from '../../health/health.server.js';
import type { QueueDefinition } from '../../queues/queue.registry.js';
import { createQueueWorker } from '../base.processor.js';

export function createImportProcessor(deps: {
  def: QueueDefinition;
  connection: ConnectionOptions;
  mongoClient: MongoClient;
  logger: Logger;
  metrics: WorkerMetricsRegistry;
}) {
  return createQueueWorker<{ institutionId: string; importId: string }>({
    def: deps.def,
    connection: deps.connection,
    logger: deps.logger,
    metrics: deps.metrics,
    handle: async ({ job, log }) => {
      const db = deps.mongoClient.db();
      const { institutionId, importId } = job.data;
      if (!institutionId || !importId) return;
      await db
        .collection<{ _id: string }>('import_jobs')
        .updateOne(
          { _id: importId, institutionId },
          { $set: { status: 'COMPLETED', finishedAt: new Date(), updatedAt: new Date() } },
        );
      log.info({ importId, institutionId }, 'Processed import job');
    },
  });
}
