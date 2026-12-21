import type { ConnectionOptions } from 'bullmq';
import type { MongoClient } from 'mongodb';
import type { Logger } from 'pino';
import type { WorkerMetricsRegistry } from '../../health/health.server.js';
import type { QueueDefinition } from '../../queues/queue.registry.js';
import { createQueueWorker } from '../base.processor.js';

export function createExportProcessor(deps: {
  def: QueueDefinition;
  connection: ConnectionOptions;
  mongoClient: MongoClient;
  logger: Logger;
  metrics: WorkerMetricsRegistry;
}) {
  return createQueueWorker<{ institutionId: string; exportId?: string }>({
    def: deps.def,
    connection: deps.connection,
    logger: deps.logger,
    metrics: deps.metrics,
    handle: async ({ job, log }) => {
      const db = deps.mongoClient.db();
      const { institutionId, exportId } = job.data;
      if (!institutionId || !exportId) return;
      await db
        .collection<{ _id: string }>('export_jobs')
        .updateOne(
          { _id: exportId, institutionId },
          { $set: { status: 'COMPLETED', finishedAt: new Date(), updatedAt: new Date() } },
        );
      log.info({ exportId, institutionId }, 'Processed export job');
    },
  });
}
