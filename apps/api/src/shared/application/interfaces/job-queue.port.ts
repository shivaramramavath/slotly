export interface JobOptions {
  jobId?: string;
  attempts?: number;
  backoffMs?: number;
  delayMs?: number;
}

export interface EnqueuedJob<T = unknown> {
  id: string;
  queue: string;
  name: string;
  data: T;
  attemptsMade: number;
}

export type JobProcessor<T = unknown> = (job: EnqueuedJob<T>) => Promise<void>;

export interface IJobQueue {
  enqueue<T>(queue: string, name: string, data: T, options?: JobOptions): Promise<string>;
  registerProcessor<T>(queue: string, processor: JobProcessor<T>): void;
  getDeadLetterJobs(queue: string): Promise<EnqueuedJob[]>;
}

export interface IScheduler {
  scheduleOnce<T>(
    queue: string,
    name: string,
    data: T,
    runAt: Date,
    options?: JobOptions,
  ): Promise<string>;
  scheduleRecurring<T>(
    queue: string,
    name: string,
    data: T,
    cronExpression: string,
    key: string,
  ): Promise<void>;
  cancelRecurring(queue: string, key: string): Promise<void>;
}
