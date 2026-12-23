import type { IIdGenerator } from '../../src/shared/application/interfaces/id-generator.port.js';
import type {
  EnqueuedJob,
  IJobQueue,
  IScheduler,
  JobOptions,
  JobProcessor,
} from '../../src/shared/application/interfaces/job-queue.port.js';
import { UlidGenerator } from '../../src/shared/common/utils/id-generator.adapter.js';

export class InlineFakeJobQueue implements IJobQueue, IScheduler {
  private readonly processors = new Map<string, JobProcessor<unknown>>();
  private readonly dlq = new Map<string, EnqueuedJob[]>();
  private readonly recurring = new Map<string, { cron: string; data: unknown }>();

  constructor(private readonly idGen: IIdGenerator = new UlidGenerator()) {}

  registerProcessor<T>(queue: string, processor: JobProcessor<T>): void {
    this.processors.set(queue, processor as JobProcessor<unknown>);
  }

  async enqueue<T>(
    queue: string,
    name: string,
    data: T,
    options?: JobOptions,
  ): Promise<string> {
    const id = options?.jobId ?? this.idGen.nextId();
    const maxAttempts = options?.attempts ?? 3;
    const processor = this.processors.get(queue);

    const job: EnqueuedJob<T> = {
      id,
      queue,
      name,
      data,
      attemptsMade: 0,
    };

    if (!processor) {
      return id;
    }

    let lastErr: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      job.attemptsMade = attempt;
      try {
        await processor(job);
        return id;
      } catch (err) {
        lastErr = err;
      }
    }

    const deadList = this.dlq.get(queue) ?? [];
    deadList.push(job);
    this.dlq.set(queue, deadList);
    void lastErr;
    return id;
  }

  async getDeadLetterJobs(queue: string): Promise<EnqueuedJob[]> {
    return [...(this.dlq.get(queue) ?? [])];
  }

  async scheduleOnce<T>(
    queue: string,
    name: string,
    data: T,
    _runAt: Date,
    options?: JobOptions,
  ): Promise<string> {
    return this.enqueue(queue, name, data, options);
  }

  async scheduleRecurring<T>(
    queue: string,
    _name: string,
    data: T,
    cronExpression: string,
    key: string,
  ): Promise<void> {
    this.recurring.set(`${queue}:${key}`, { cron: cronExpression, data });
  }

  async cancelRecurring(queue: string, key: string): Promise<void> {
    this.recurring.delete(`${queue}:${key}`);
  }
}
