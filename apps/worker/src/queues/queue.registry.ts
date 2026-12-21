import type { QueueConfig } from '@slotly/config';
import type { JobsOptions } from 'bullmq';

export interface QueueDefinition {
  readonly name: string;
  readonly dlqName: string;
  readonly concurrency: number;
  readonly defaultJobOptions: JobsOptions;
}

export function buildQueueRegistry(cfg: QueueConfig): Record<string, QueueDefinition> {
  const baseOpts: JobsOptions = {
    attempts: cfg.retryAttempts,
    backoff: { type: 'exponential', delay: cfg.backoffMs },
    removeOnComplete: 100,
    removeOnFail: false,
  };

  return {
    email: {
      name: cfg.emailQueue,
      dlqName: `${cfg.emailQueue}.dlq`,
      concurrency: cfg.emailConcurrency,
      defaultJobOptions: baseOpts,
    },
    generation: {
      name: cfg.generationQueue,
      dlqName: cfg.generationDlq,
      concurrency: cfg.generationConcurrency,
      defaultJobOptions: baseOpts,
    },
    import: {
      name: cfg.importQueue,
      dlqName: `${cfg.importQueue}.dlq`,
      concurrency: cfg.defaultConcurrency,
      defaultJobOptions: baseOpts,
    },
    export: {
      name: cfg.exportQueue,
      dlqName: `${cfg.exportQueue}.dlq`,
      concurrency: cfg.defaultConcurrency,
      defaultJobOptions: baseOpts,
    },
    outbox: {
      name: cfg.outboxQueue,
      dlqName: `${cfg.outboxQueue}.dlq`,
      concurrency: cfg.defaultConcurrency,
      defaultJobOptions: baseOpts,
    },
    publish: {
      name: cfg.publishQueue,
      dlqName: `${cfg.publishQueue}.dlq`,
      concurrency: cfg.defaultConcurrency,
      defaultJobOptions: baseOpts,
    },
    cache: {
      name: cfg.cacheQueue,
      dlqName: `${cfg.cacheQueue}.dlq`,
      concurrency: cfg.defaultConcurrency,
      defaultJobOptions: baseOpts,
    },
    analytics: {
      name: cfg.analyticsQueue,
      dlqName: `${cfg.analyticsQueue}.dlq`,
      concurrency: 2,
      defaultJobOptions: baseOpts,
    },
    notifications: {
      name: cfg.notificationsQueue,
      dlqName: `${cfg.notificationsQueue}.dlq`,
      concurrency: cfg.defaultConcurrency,
      defaultJobOptions: baseOpts,
    },
    maintenance: {
      name: cfg.maintenanceQueue,
      dlqName: `${cfg.maintenanceQueue}.dlq`,
      concurrency: 2,
      defaultJobOptions: baseOpts,
    },
    reconcile: {
      name: cfg.reconcileQueue,
      dlqName: `${cfg.reconcileQueue}.dlq`,
      concurrency: 2,
      defaultJobOptions: baseOpts,
    },
    cron: {
      name: cfg.cronQueue,
      dlqName: `${cfg.cronQueue}.dlq`,
      concurrency: 2,
      defaultJobOptions: baseOpts,
    },
  };
}
