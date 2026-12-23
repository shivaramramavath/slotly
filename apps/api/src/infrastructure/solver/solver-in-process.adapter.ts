import type { OnModuleDestroy } from '@nestjs/common';
import { SolverSolveResponseSchema, type SolverSolveResponse } from '@slotly/contracts';
import {
  SolverThreadPool,
  type SolverPoolOptions,
  type SolverPoolStats,
  type SolverProgressEvent,
} from '@slotly/solver';
import type { Redis } from 'ioredis';
import type { ISolver, SolverSolveInput } from '../../shared/application/interfaces/solver.port.js';

export class InProcessSolverAdapter implements ISolver, OnModuleDestroy {
  private readonly pool: SolverThreadPool;

  constructor(
    options: Partial<SolverPoolOptions> = {},
    private readonly redis?: Pick<Redis, 'publish' | 'get'>,
  ) {
    this.pool = new SolverThreadPool(options);
  }

  getStats(): SolverPoolStats {
    return this.pool.getStats();
  }

  cancel(runId: string): boolean {
    return this.pool.cancel(runId);
  }

  async solve(input: SolverSolveInput): Promise<SolverSolveResponse> {
    let cancelPollTimer: ReturnType<typeof setInterval> | undefined;

    if (this.redis) {
      const cancelKey = `slotly:gen_cancel:${input.runId}`;
      cancelPollTimer = setInterval(() => {
        void this.redis
          ?.get(cancelKey)
          .then((val) => {
            if (val) {
              this.pool.cancel(input.runId);
            }
          })
          .catch(() => {
            // Ignore transient Redis poll errors during solve
          });
      }, 500);
    }

    const onProgress = (event: SolverProgressEvent) => {
      if (!this.redis) return;
      void this.redis
        .publish(`slotly:gen_progress:${input.runId}`, JSON.stringify(event))
        .catch(() => {
          // Ignore transient Redis publish errors
        });
    };

    try {
      const raw = await this.pool.solve(
        {
          runId: input.runId,
          snapshotHash: input.snapshotHash,
          workingDays: input.workingDays,
          periodsPerDay: input.periodsPerDay,
          alternatives: input.alternatives,
          timeLimitSeconds: input.timeLimitSeconds,
          seed: input.seed,
          snapshot: input.snapshot,
          state: input.state,
          constraints: input.constraints,
          priorities: input.priorities,
        },
        onProgress,
      );
      return SolverSolveResponseSchema.parse(raw);
    } finally {
      if (cancelPollTimer) clearInterval(cancelPollTimer);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.shutdown();
  }
}
