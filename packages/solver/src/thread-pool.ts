import os from 'node:os';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import type {
  SolverPoolOptions,
  SolverPoolStats,
  SolverProgressEvent,
  SolverSolveRequest,
  SolverSolveResponse,
  WorkerInboundMessage,
  WorkerOutboundMessage,
} from './types.js';

interface QueuedSolveJob {
  jobId: string;
  institutionId: string;
  request: SolverSolveRequest;
  onProgress?: (event: SolverProgressEvent) => void;
  resolve: (res: SolverSolveResponse) => void;
  reject: (err: Error) => void;
}

interface WorkerSlot {
  id: number;
  worker: Worker;
  busy: boolean;
  currentJob: QueuedSolveJob | null;
}

export class SolverQueueFullError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SolverQueueFullError';
  }
}

export class SolverPoolShutdownError extends Error {
  constructor() {
    super('Solver thread pool is shutting down');
    this.name = 'SolverPoolShutdownError';
  }
}

export class SolverThreadPool {
  private readonly options: Required<SolverPoolOptions>;
  private readonly slots: WorkerSlot[] = [];
  private readonly queue: QueuedSolveJob[] = [];
  private readonly activeByInstitution = new Map<string, number>();
  private readonly cancelledRunIds = new Set<string>();
  private readonly loopDelay: ReturnType<typeof monitorEventLoopDelay>;
  private nextSlotId = 1;
  private nextJobSeq = 1;
  private shuttingDown = false;
  private completedJobs = 0;
  private failedJobs = 0;
  private cancelledJobs = 0;

  constructor(options?: Partial<SolverPoolOptions>) {
    const defaultPoolSize = Math.max(1, Math.min(4, os.cpus().length - 1));
    const defaultEntry = fileURLToPath(new URL('./worker-entry.js', import.meta.url));
    this.options = {
      poolSize: options?.poolSize ?? defaultPoolSize,
      maxQueueSize: options?.maxQueueSize ?? 32,
      maxPerInstitution: options?.maxPerInstitution ?? 2,
      workerMaxMemoryMb: options?.workerMaxMemoryMb ?? 512,
      workerEntryPath: options?.workerEntryPath ?? defaultEntry,
    };

    this.loopDelay = monitorEventLoopDelay({ resolution: 20 });
    this.loopDelay.enable();
  }

  private ensureWorkers(): void {
    while (this.slots.length < this.options.poolSize && !this.shuttingDown) {
      this.spawnSlot();
    }
  }

  private spawnSlot(): WorkerSlot {
    const id = this.nextSlotId++;
    const worker = new Worker(this.options.workerEntryPath, {
      resourceLimits: {
        maxOldGenerationSizeMb: this.options.workerMaxMemoryMb,
      },
    });

    const slot: WorkerSlot = { id, worker, busy: false, currentJob: null };

    worker.on('message', (msg: WorkerOutboundMessage) => {
      const job = slot.currentJob;
      if (!job || job.jobId !== msg.jobId) return;

      if (msg.type === 'progress' && msg.event) {
        job.onProgress?.(msg.event);
        return;
      }

      if (msg.type === 'result' && msg.response) {
        this.finishJob(slot, job);
        if (msg.response.status === 'CANCELLED') {
          this.cancelledJobs++;
        } else {
          this.completedJobs++;
        }
        job.resolve(msg.response);
        this.dispatchNext();
        return;
      }

      if (msg.type === 'error') {
        this.finishJob(slot, job);
        this.failedJobs++;
        job.reject(new Error(msg.error ?? 'Solver worker failed'));
        this.dispatchNext();
      }
    });

    worker.on('error', (err) => {
      const job = slot.currentJob;
      if (job) {
        this.finishJob(slot, job);
        this.failedJobs++;
        job.reject(err instanceof Error ? err : new Error(String(err)));
      }
      this.removeSlot(slot);
      if (!this.shuttingDown) {
        this.ensureWorkers();
        this.dispatchNext();
      }
    });

    worker.on('exit', (code) => {
      const job = slot.currentJob;
      if (job) {
        this.finishJob(slot, job);
        this.failedJobs++;
        job.reject(new Error(`Solver worker exited unexpectedly with code ${code}`));
      }
      this.removeSlot(slot);
      if (!this.shuttingDown) {
        this.ensureWorkers();
        this.dispatchNext();
      }
    });

    this.slots.push(slot);
    return slot;
  }

  private removeSlot(slot: WorkerSlot): void {
    const idx = this.slots.indexOf(slot);
    if (idx !== -1) this.slots.splice(idx, 1);
  }

  private finishJob(slot: WorkerSlot, job: QueuedSolveJob): void {
    slot.busy = false;
    slot.currentJob = null;
    this.cancelledRunIds.delete(job.request.runId);
    const cur = this.activeByInstitution.get(job.institutionId) ?? 0;
    if (cur <= 1) {
      this.activeByInstitution.delete(job.institutionId);
    } else {
      this.activeByInstitution.set(job.institutionId, cur - 1);
    }
  }

  solve(
    request: SolverSolveRequest,
    onProgress?: (event: SolverProgressEvent) => void,
  ): Promise<SolverSolveResponse> {
    if (this.shuttingDown) {
      return Promise.reject(new SolverPoolShutdownError());
    }

    const institutionId = request.institutionId ?? '__default__';
    const instActive = this.activeByInstitution.get(institutionId) ?? 0;
    if (instActive >= this.options.maxPerInstitution) {
      return Promise.reject(
        new SolverQueueFullError(
          `Institution concurrency limit (${this.options.maxPerInstitution}) reached.`,
        ),
      );
    }

    if (this.queue.length >= this.options.maxQueueSize) {
      return Promise.reject(
        new SolverQueueFullError(
          `Solver queue is full (${this.options.maxQueueSize} pending jobs).`,
        ),
      );
    }

    this.ensureWorkers();

    return new Promise<SolverSolveResponse>((resolve, reject) => {
      const job: QueuedSolveJob = {
        jobId: `job_${this.nextJobSeq++}`,
        institutionId,
        request,
        onProgress,
        resolve,
        reject,
      };
      this.activeByInstitution.set(institutionId, instActive + 1);
      this.queue.push(job);
      this.dispatchNext();
    });
  }

  cancel(runId: string): boolean {
    this.cancelledRunIds.add(runId);

    // Check queued jobs first
    const qIdx = this.queue.findIndex((j) => j.request.runId === runId);
    if (qIdx !== -1) {
      const [job] = this.queue.splice(qIdx, 1);
      if (job) {
        const cur = this.activeByInstitution.get(job.institutionId) ?? 0;
        if (cur <= 1) this.activeByInstitution.delete(job.institutionId);
        else this.activeByInstitution.set(job.institutionId, cur - 1);

        this.cancelledJobs++;
        job.resolve({
          status: 'CANCELLED',
          snapshotHash: job.request.snapshotHash,
          solverVersion: 'slotly-ts-cp-1.0',
          seed: job.request.seed,
          candidates: [],
          partialAllocatedSections: [],
          partialFailedSections: [],
          logs: ['Run cancelled while queued in solver pool.'],
        });
        return true;
      }
    }

    // Signal active worker
    for (const slot of this.slots) {
      if (slot.busy && slot.currentJob?.request.runId === runId) {
        const msg: WorkerInboundMessage = {
          type: 'cancel',
          jobId: slot.currentJob.jobId,
          runId,
        };
        slot.worker.postMessage(msg);
        return true;
      }
    }

    return false;
  }

  private dispatchNext(): void {
    if (this.shuttingDown) return;
    for (const slot of this.slots) {
      if (slot.busy) continue;
      const nextJob = this.queue.shift();
      if (!nextJob) break;

      if (this.cancelledRunIds.has(nextJob.request.runId)) {
        this.cancelledRunIds.delete(nextJob.request.runId);
        const cur = this.activeByInstitution.get(nextJob.institutionId) ?? 0;
        if (cur <= 1) this.activeByInstitution.delete(nextJob.institutionId);
        else this.activeByInstitution.set(nextJob.institutionId, cur - 1);
        this.cancelledJobs++;
        nextJob.resolve({
          status: 'CANCELLED',
          snapshotHash: nextJob.request.snapshotHash,
          solverVersion: 'slotly-ts-cp-1.0',
          seed: nextJob.request.seed,
          candidates: [],
          partialAllocatedSections: [],
          partialFailedSections: [],
          logs: ['Run cancelled before worker execution.'],
        });
        continue;
      }

      slot.busy = true;
      slot.currentJob = nextJob;
      const msg: WorkerInboundMessage = {
        type: 'solve',
        jobId: nextJob.jobId,
        request: nextJob.request,
      };
      slot.worker.postMessage(msg);
    }
  }

  getStats(): SolverPoolStats {
    const busyWorkers = this.slots.filter((s) => s.busy).length;
    const toMs = (ns: number) => Math.round((ns / 1_000_000) * 100) / 100;
    return {
      poolSize: this.options.poolSize,
      activeWorkers: this.slots.length,
      busyWorkers,
      queuedJobs: this.queue.length,
      completedJobs: this.completedJobs,
      failedJobs: this.failedJobs,
      cancelledJobs: this.cancelledJobs,
      eventLoopLagMs: {
        p50: toMs(this.loopDelay.percentile(50)),
        p95: toMs(this.loopDelay.percentile(95)),
        p99: toMs(this.loopDelay.percentile(99)),
        max: toMs(this.loopDelay.max),
      },
    };
  }

  async shutdown(): Promise<void> {
    this.shuttingDown = true;
    this.loopDelay.disable();

    // Reject remaining queued jobs
    while (this.queue.length > 0) {
      const job = this.queue.shift()!;
      const cur = this.activeByInstitution.get(job.institutionId) ?? 0;
      if (cur <= 1) this.activeByInstitution.delete(job.institutionId);
      else this.activeByInstitution.set(job.institutionId, cur - 1);
      job.reject(new SolverPoolShutdownError());
    }

    await Promise.all(this.slots.map((s) => s.worker.terminate()));
    this.slots.length = 0;
  }
}
