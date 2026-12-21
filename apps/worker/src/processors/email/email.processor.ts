import type { WorkerConfig } from '@slotly/config';
import type { ConnectionOptions } from 'bullmq';
import type { MongoClient } from 'mongodb';
import type { Logger } from 'pino';
import type { WorkerMetricsRegistry } from '../../health/health.server.js';
import type { QueueDefinition } from '../../queues/queue.registry.js';
import { createQueueWorker } from '../base.processor.js';
import { handleEmailJob, type EmailJobPayload } from './email.handler.js';

export function createEmailProcessor(deps: {
  def: QueueDefinition;
  connection: ConnectionOptions;
  mongoClient: MongoClient;
  cfg: WorkerConfig['mail'];
  logger: Logger;
  metrics: WorkerMetricsRegistry;
}) {
  return createQueueWorker<EmailJobPayload>({
    def: deps.def,
    connection: deps.connection,
    logger: deps.logger,
    metrics: deps.metrics,
    handle: async ({ job, log }) => {
      await handleEmailJob({
        db: deps.mongoClient.db(),
        cfg: deps.cfg,
        payload: job.data,
        logger: log,
      });
    },
  });
}
