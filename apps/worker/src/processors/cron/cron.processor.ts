import type { ConnectionOptions } from 'bullmq';
import type { MongoClient } from 'mongodb';
import type { Logger } from 'pino';
import type { WorkerMetricsRegistry } from '../../health/health.server.js';
import type { QueueDefinition } from '../../queues/queue.registry.js';
import { createQueueWorker } from '../base.processor.js';
import { handleMaintenanceJob } from '../maintenance/maintenance.handler.js';
import { handleReconcileJob } from '../reconcile/reconcile.handler.js';

export function createCronProcessor(deps: {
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
      const db = deps.mongoClient.db();
      if (
        job.name === 'expire-and-remind-invitations' ||
        job.name === 'purge-expired-institutions' ||
        job.name === 'purge-expired-drafts' ||
        job.name === 'daily-suspension-check'
      ) {
        await handleMaintenanceJob({ db, jobName: job.name, logger: log });
        if (job.name === 'expire-and-remind-invitations') {
          await handleMaintenanceJob({ db, jobName: 'purge-expired-institutions', logger: log });
        }
        return;
      }
      await handleReconcileJob({ db, jobName: job.name, logger: log });
    },
  });
}
