import { Controller, Get, Inject, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import net from 'node:net';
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
