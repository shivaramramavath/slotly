import { z } from 'zod';

export const queueSchema = z.object({
  emailQueue: z.string().min(1).default('email'),
  generationQueue: z.string().min(1).default('generation'),
  generationDlq: z.string().min(1).default('generation-dlq'),
  importQueue: z.string().min(1).default('import'),
  exportQueue: z.string().min(1).default('institution-export'),
  outboxQueue: z.string().min(1).default('outbox'),
  publishQueue: z.string().min(1).default('publish-projection'),
  cacheQueue: z.string().min(1).default('cache'),
  analyticsQueue: z.string().min(1).default('analytics-rollup'),
  notificationsQueue: z.string().min(1).default('notifications-digest'),
  maintenanceQueue: z.string().min(1).default('maintenance'),
  reconcileQueue: z.string().min(1).default('reconcile'),
  cronQueue: z.string().min(1).default('cron'),
  emailConcurrency: z.coerce.number().int().min(1).max(50).default(5),
  generationConcurrency: z.coerce.number().int().min(1).max(20).default(2),
  defaultConcurrency: z.coerce.number().int().min(1).max(50).default(4),
  retryAttempts: z.coerce.number().int().min(1).max(10).default(3),
  backoffMs: z.coerce.number().int().positive().default(2000),
  outboxPollIntervalMs: z.coerce.number().int().positive().default(2000),
  workerHealthPort: z.coerce.number().int().min(1).max(65535).default(9091),
  minuteReconcileCron: z.string().min(1).default('* * * * *'),
  hourlyMaintenanceCron: z.string().min(1).default('0 * * * *'),
  nightlyRollupCron: z.string().min(1).default('0 2 * * *'),
  dailySuspensionCron: z.string().min(1).default('0 3 * * *'),
});

export type QueueConfig = z.infer<typeof queueSchema>;
