import type { ConnectionOptions } from 'bullmq';
import type { MongoClient } from 'mongodb';
import type { Logger } from 'pino';
import type { WorkerMetricsRegistry } from '../../health/health.server.js';
import type { QueueDefinition } from '../../queues/queue.registry.js';
import { createQueueWorker } from '../base.processor.js';

export function createDigestProcessor(deps: {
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
    handle: async ({ log }) => {
      const unreadCount = await deps.mongoClient
        .db()
        .collection('notifications')
        .countDocuments({ readAt: null });
      log.info({ unreadCount }, 'Processed notification digest check');
    },
  });
}
