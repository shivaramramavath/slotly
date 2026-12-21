import { Controller, Get, Inject, Optional, ServiceUnavailableException } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { MongoClient } from 'mongodb';
import { AppConfigService } from '../../config/config.service.js';
import { Public } from '../../modules/auth/presentation/decorators.js';

export const MONGO_CLIENT = Symbol('MONGO_CLIENT');
export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

@Public()
@Controller()
export class HealthController {
  constructor(
    @Optional() @Inject(MONGO_CLIENT) private readonly mongo?: MongoClient,
    @Optional() @Inject(REDIS_CLIENT) private readonly redis?: Redis,
    @Optional() @Inject(AppConfigService) private readonly config?: AppConfigService,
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

    if (!healthy) {
      throw new ServiceUnavailableException({
        code: 'SERVICE_UNAVAILABLE',
        message: 'One or more dependencies are not ready',
        details: checks,
      });
    }

    return { status: 'ready', checks };
  }

  @Get('metrics')
  metrics() {
    const mem = process.memoryUsage();
    return [
      '# HELP slotly_process_uptime_seconds Process uptime in seconds',
      '# TYPE slotly_process_uptime_seconds gauge',
      `slotly_process_uptime_seconds ${Math.round(process.uptime())}`,
      '# HELP slotly_process_heap_used_bytes Resident heap bytes',
      '# TYPE slotly_process_heap_used_bytes gauge',
      `slotly_process_heap_used_bytes ${mem.heapUsed}`,
    ].join('\n');
  }

  @Get('dev/emails')
  devEmails() {
    if (this.config?.app.nodeEnv === 'production') {
      return { emails: [] };
    }
    return {
      emails: [],
      note: 'In development, view emails in Mailpit UI (port 8025).',
    };
  }
}
