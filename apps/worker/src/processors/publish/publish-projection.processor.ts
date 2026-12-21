import type { ConnectionOptions } from 'bullmq';
import type { MongoClient } from 'mongodb';
import type { Logger } from 'pino';
import type { WorkerMetricsRegistry } from '../../health/health.server.js';
import type { QueueDefinition } from '../../queues/queue.registry.js';
import { createQueueWorker } from '../base.processor.js';

export function createPublishProjectionProcessor(deps: {
  def: QueueDefinition;
  connection: ConnectionOptions;
  mongoClient: MongoClient;
  logger: Logger;
  metrics: WorkerMetricsRegistry;
}) {
  return createQueueWorker<{ institutionId: string; projectId: string; versionId: string }>({
    def: deps.def,
    connection: deps.connection,
    logger: deps.logger,
    metrics: deps.metrics,
    handle: async ({ job, log }) => {
      const db = deps.mongoClient.db();
      const { institutionId, projectId, versionId } = job.data;
      if (!institutionId || !projectId || !versionId) return;
      await db
        .collection<{ _id: string }>('timetable_versions')
        .updateOne(
          { _id: versionId, institutionId, projectId },
          { $set: { projectionSyncedAt: new Date(), updatedAt: new Date() } },
        );
      log.info({ institutionId, projectId, versionId }, 'Synced published timetable projection');
    },
  });
}
