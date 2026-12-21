import type { QueueConfig } from '@slotly/config';
import type { Queue } from 'bullmq';

export interface SchedulerDefinition {
  id: string;
  pattern: string;
  jobName: string;
}

export function getScheduleCatalog(cfg: QueueConfig): SchedulerDefinition[] {
  return [
    {
      id: 'minute-reconcile',
      pattern: cfg.minuteReconcileCron,
      jobName: 'reconcile-blueprint-views',
    },
    {
      id: 'hourly-invitations',
      pattern: cfg.hourlyMaintenanceCron,
      jobName: 'expire-and-remind-invitations',
    },
    {
      id: 'nightly-stuck-emails',
      pattern: cfg.nightlyRollupCron,
      jobName: 'check-stuck-queued-emails',
    },
    {
      id: 'daily-suspension-check',
      pattern: cfg.dailySuspensionCron,
      jobName: 'daily-suspension-check',
    },
  ];
}

export async function registerJobSchedulers(cronQueue: Queue, cfg: QueueConfig): Promise<void> {
  for (const item of getScheduleCatalog(cfg)) {
    await cronQueue.upsertJobScheduler(
      item.id,
      { pattern: item.pattern },
      { name: item.jobName, data: {} },
    );
  }
}
