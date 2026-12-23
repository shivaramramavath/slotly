import { Queue, Worker, type ConnectionOptions, type Job } from 'bullmq';
import type {
  EnqueuedJob,
  IJobQueue,
  IScheduler,
  JobOptions,
  JobProcessor,
} from '../../../shared/application/interfaces/job-queue.port.js';

export class BullMqJobQueue implements IJobQueue, IScheduler {
  private readonly queues = new Map<string, Queue>();
  private readonly dlqs = new Map<string, Queue>();
  private readonly workers = new Map<string, Worker>();

  constructor(private readonly connection: ConnectionOptions) {}

  private getQueue(name: string): Queue {
    let q = this.queues.get(name);
    if (!q) {
      q = new Queue(name, { connection: this.connection });
      this.queues.set(name, q);
    }
    return q;
  }

  private getDlq(name: string): Queue {
    const dlqName = `${name}.dlq`;
    let q = this.dlqs.get(dlqName);
    if (!q) {
      q = new Queue(dlqName, { connection: this.connection });
      this.dlqs.set(dlqName, q);
    }
    return q;
  }

  async enqueue<T>(
    queue: string,
    name: string,
    data: T,
    options?: JobOptions,
  ): Promise<string> {
    const q = this.getQueue(queue);
    const job = await q.add(name, data, {
      jobId: options?.jobId,
      attempts: options?.attempts ?? 3,
      backoff: {
        type: 'exponential',
        delay: options?.backoffMs ?? 500,
      },
      delay: options?.delayMs,
      removeOnComplete: 100,
      removeOnFail: false,
    });
    return String(job.id);
  }

  registerProcessor<T>(queue: string, processor: JobProcessor<T>): void {
    if (this.workers.has(queue)) return;

    const worker = new Worker(
      queue,
      async (job: Job<T>) => {
        await processor({
          id: String(job.id),
          queue,
          name: job.name,
          data: job.data,
          attemptsMade: job.attemptsMade + 1,
        });
      },
      { connection: this.connection },
    );

    worker.on('failed', async (job, err) => {
      if (!job) return;
      const maxAttempts = job.opts.attempts ?? 1;
      if (job.attemptsMade >= maxAttempts) {
        const dlq = this.getDlq(queue);
        await dlq.add(job.name, {
          originalId: job.id,
          data: job.data,
          error: err.message,
        });
      }
    });

    this.workers.set(queue, worker);
  }

  async getDeadLetterJobs(queue: string): Promise<EnqueuedJob[]> {
    const dlq = this.getDlq(queue);
    const jobs = await dlq.getJobs(['waiting', 'delayed', 'completed', 'failed']);
    return jobs.map((j) => ({
      id: String(j.id),
      queue: `${queue}.dlq`,
      name: j.name,
      data: j.data,
      attemptsMade: j.attemptsMade,
    }));
  }

  async scheduleOnce<T>(
    queue: string,
    name: string,
    data: T,
    runAt: Date,
    options?: JobOptions,
  ): Promise<string> {
    const delayMs = Math.max(0, runAt.getTime() - Date.now());
    return this.enqueue(queue, name, data, { ...options, delayMs });
  }

  async scheduleRecurring<T>(
    queue: string,
    name: string,
    data: T,
    cronExpression: string,
    key: string,
  ): Promise<void> {
    const q = this.getQueue(queue);
    await q.upsertJobScheduler(key, { pattern: cronExpression }, { name, data });
  }

  async cancelRecurring(queue: string, key: string): Promise<void> {
    const q = this.getQueue(queue);
    await q.removeJobScheduler(key);
  }

  async close(): Promise<void> {
    await Promise.all([...this.workers.values()].map((w) => w.close()));
    await Promise.all([...this.queues.values()].map((q) => q.close()));
    await Promise.all([...this.dlqs.values()].map((q) => q.close()));
  }
}
