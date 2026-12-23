import { Controller, Get, Inject, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import net from 'node:net';
import type { Redis } from 'ioredis';
import type { MongoClient } from 'mongodb';
import { AppConfigService } from '../config/config.service.js';
import { REDIS_CLIENT } from '../infrastructure/cache/cache.module.js';
import { MONGO_CLIENT } from '../infrastructure/database/database.module.js';
import type { InProcessSolverAdapter } from '../infrastructure/solver/solver-in-process.adapter.js';
import { Public } from '../modules/auth/presentation/http/decorators/decorators.js';
import type { ISolver } from '../shared/application/interfaces/solver.port.js';
import { CORE_TOKENS } from '../shared/application/interfaces/tokens.js';

@Public()
@Controller()
export class HealthController {
  constructor(
    @Optional() @Inject(MONGO_CLIENT) private readonly mongo?: MongoClient,
    @Optional() @Inject(REDIS_CLIENT) private readonly redis?: Redis,
    @Optional() @Inject(AppConfigService) private readonly config?: AppConfigService,
    @Optional() @Inject(CORE_TOKENS.SOLVER) private readonly solver?: ISolver,
  ) {}

  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'slotly-api',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  async ready() {
    const checks: Record<string, string> = {};
    let healthy = true;

    if (this.mongo) {
      try {
        await this.mongo.db().command({ ping: 1 });
        checks.mongo = 'up';
      } catch {
        checks.mongo = 'down';
        healthy = false;
      }
    } else {
      checks.mongo = 'not_configured';
    }

    if (this.redis) {
      try {
        await this.redis.ping();
        checks.redis = 'up';
      } catch {
        checks.redis = 'down';
        healthy = false;
      }
    } else {
      checks.redis = 'not_configured';
    }

    if (this.config?.app.nodeEnv !== 'production' && this.config?.mail.transport === 'smtp') {
      const smtpUp = await new Promise<boolean>((resolve) => {
        const socket = net.createConnection({
          host: this.config!.mail.smtpHost,
          port: this.config!.mail.smtpPort,
        });
        const timer = setTimeout(() => {
          socket.destroy();
          resolve(false);
        }, 500);
        socket.on('connect', () => {
          clearTimeout(timer);
          socket.end();
          resolve(true);
        });
        socket.on('error', () => {
          clearTimeout(timer);
          resolve(false);
        });
      });
      checks.mail = smtpUp ? 'up' : 'degraded';
    }

    if (!healthy) {
      throw new ServiceUnavailableException({
        code: 'SERVICE_UNAVAILABLE',
        message: 'One or more dependencies are not ready',
        details: checks,
      });
    }

    const solverStats =
      this.solver && 'getStats' in this.solver
        ? (this.solver as InProcessSolverAdapter).getStats()
        : undefined;
    if (solverStats) {
      checks.solver = 'in-process';
    }

    return { status: 'ready', checks, ...(solverStats ? { solver: solverStats } : {}) };
  }

  @Get('metrics')
  metrics() {
    const mem = process.memoryUsage();
    const lines = [
      '# HELP slotly_process_uptime_seconds Process uptime in seconds',
      '# TYPE slotly_process_uptime_seconds gauge',
      `slotly_process_uptime_seconds ${Math.round(process.uptime())}`,
      '# HELP slotly_process_heap_used_bytes Resident heap bytes',
      '# TYPE slotly_process_heap_used_bytes gauge',
      `slotly_process_heap_used_bytes ${mem.heapUsed}`,
    ];

    if (this.solver && 'getStats' in this.solver) {
      const s = (this.solver as InProcessSolverAdapter).getStats();
      lines.push(
        '# HELP slotly_solver_pool_workers_active Active worker threads in solver pool',
        '# TYPE slotly_solver_pool_workers_active gauge',
        `slotly_solver_pool_workers_active ${s.activeWorkers}`,
        '# HELP slotly_solver_pool_workers_busy Busy worker threads in solver pool',
        '# TYPE slotly_solver_pool_workers_busy gauge',
        `slotly_solver_pool_workers_busy ${s.busyWorkers}`,
        '# HELP slotly_solver_pool_queued_jobs Queued solve jobs',
        '# TYPE slotly_solver_pool_queued_jobs gauge',
        `slotly_solver_pool_queued_jobs ${s.queuedJobs}`,
        '# HELP slotly_solver_pool_completed_jobs Completed solve jobs',
        '# TYPE slotly_solver_pool_completed_jobs counter',
        `slotly_solver_pool_completed_jobs ${s.completedJobs}`,
        '# HELP slotly_solver_event_loop_lag_p95_ms Event loop lag p95 in milliseconds',
        '# TYPE slotly_solver_event_loop_lag_p95_ms gauge',
        `slotly_solver_event_loop_lag_p95_ms ${s.eventLoopLagMs.p95}`,
      );
    }

    return lines.join('\n');
  }

  @Get('dev/emails')
  async devEmails() {
    if (this.config?.app.nodeEnv === 'production') {
      throw new NotFoundException();
    }
    const emails = this.mongo
      ? await this.mongo
          .db()
          .collection('email_log')
          .find({})
          .sort({ createdAt: -1 })
          .limit(20)
          .toArray()
      : [];
    return {
      emails,
      note: 'In development, view emails in Mailpit UI (port 8025).',
    };
  }
}
