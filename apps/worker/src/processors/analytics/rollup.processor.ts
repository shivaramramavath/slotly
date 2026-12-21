import type { ConnectionOptions } from 'bullmq';
import type { MongoClient } from 'mongodb';
import type { Logger } from 'pino';
import type { WorkerMetricsRegistry } from '../../health/health.server.js';
import type { QueueDefinition } from '../../queues/queue.registry.js';
import { createQueueWorker } from '../base.processor.js';

export function createAnalyticsRollupProcessor(deps: {
  def: QueueDefinition;
  connection: ConnectionOptions;
  mongoClient: MongoClient;
  logger: Logger;
  metrics: WorkerMetricsRegistry;
}) {
  return createQueueWorker<{ institutionId?: string }>({
    def: deps.def,
    connection: deps.connection,
    logger: deps.logger,
    metrics: deps.metrics,
    handle: async ({ job, log }) => {
      const db = deps.mongoClient.db();
      const filter = job.data.institutionId ? { _id: job.data.institutionId } : {};
      const institutions = await db
        .collection<{ _id: string }>('institutions')
        .find(filter)
        .toArray();
      const now = new Date();
      for (const inst of institutions) {
        const [facultyCount, subjectCount, roomCount, projectCount] = await Promise.all([
          db.collection('faculty').countDocuments({ institutionId: inst._id, deletedAt: null }),
          db.collection('subjects').countDocuments({ institutionId: inst._id, deletedAt: null }),
          db.collection('rooms').countDocuments({ institutionId: inst._id, deletedAt: null }),
          db.collection('projects').countDocuments({ institutionId: inst._id, deletedAt: null }),
        ]);
        await db.collection('analytics_rollups').updateOne(
          { institutionId: inst._id },
          {
            $set: {
              institutionId: inst._id,
              facultyCount,
              subjectCount,
              roomCount,
              projectCount,
              computedAt: now,
            },
          },
          { upsert: true },
        );
      }
      log.info({ count: institutions.length }, 'Computed analytics rollups');
    },
  });
}
