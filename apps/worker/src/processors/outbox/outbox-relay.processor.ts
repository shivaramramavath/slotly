import type { ConnectionOptions, Queue } from 'bullmq';
import type { MongoClient } from 'mongodb';
import type { Logger } from 'pino';
import type { WorkerMetricsRegistry } from '../../health/health.server.js';
import type { QueueDefinition } from '../../queues/queue.registry.js';
import { createQueueWorker } from '../base.processor.js';
import { pollAndRelayOutboxOnce } from './outbox-relay.handler.js';

export function createOutboxRelayProcessor(deps: {
  def: QueueDefinition;
  connection: ConnectionOptions;
  mongoClient: MongoClient;
  emailQueue: Queue;
  emailDefaultOptions: QueueDefinition['defaultJobOptions'];
  logger: Logger;
  metrics: WorkerMetricsRegistry;
}) {
  return createQueueWorker<Record<string, unknown>>({
    def: deps.def,
    connection: deps.connection,
    logger: deps.logger,
    metrics: deps.metrics,
    handle: async () => {
      await pollAndRelayOutboxOnce({
        db: deps.mongoClient.db(),
        emailQueue: deps.emailQueue,
        defaultJobOptions: deps.emailDefaultOptions,
      });
    },
  });
}
