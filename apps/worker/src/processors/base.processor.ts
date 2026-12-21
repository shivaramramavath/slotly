import { Queue, Worker, type ConnectionOptions, type Job } from 'bullmq';
import type { Logger } from 'pino';
import { isPermanentError } from '../common/errors.js';
import { childJobLogger } from '../common/logger.js';
import type { WorkerMetricsRegistry } from '../health/health.server.js';
import type { QueueDefinition } from '../queues/queue.registry.js';

export interface ProcessorContext<TData> {
  job: Job<TData>;
  log: Logger;
}

export function createQueueWorker<TData extends object>(deps: {
  def: QueueDefinition;
  connection: ConnectionOptions;
  logger: Logger;
  metrics: WorkerMetricsRegistry;
  handle: (ctx: ProcessorContext<TData>) => Promise<void>;
}): { worker: Worker<TData>; dlq: Queue } {
  const dlq = new Queue(deps.def.dlqName, { connection: deps.connection });

  const worker = new Worker<TData>(
    deps.def.name,
    async (job) => {
      const data = (job.data ?? {}) as Record<string, unknown>;
      const log = childJobLogger(deps.logger, {
        jobId: String(job.id ?? ''),
        queue: deps.def.name,
        institutionId: typeof data.institutionId === 'string' ? data.institutionId : undefined,
        requestId: typeof data.requestId === 'string' ? data.requestId : undefined,
      });

      deps.metrics.incActive(deps.def.name, 1);
      try {
        await deps.handle({ job, log });
        deps.metrics.incProcessed(deps.def.name);
      } catch (err) {
        deps.metrics.incFailed(deps.def.name);
        log.error({ err, jobName: job.name }, 'Worker job failed');
        throw err;
      } finally {
        deps.metrics.incActive(deps.def.name, -1);
      }
    },
    {
      connection: deps.connection,
      concurrency: deps.def.concurrency,
    },
  );

  worker.on('failed', async (job, err) => {
    if (!job) return;
    const maxAttempts = job.opts.attempts ?? 1;
    if (isPermanentError(err) || job.attemptsMade >= maxAttempts) {
      deps.metrics.incDlq(deps.def.name);
      await dlq
        .add('dead-letter', {
          jobId: job.id,
          name: job.name,
          data: job.data,
          error: err.message,
          failedAt: new Date().toISOString(),
        })
        .catch(() => undefined);
    }
  });

  return { worker, dlq };
}
