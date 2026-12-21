import { Global, Module, type DynamicModule, type OnModuleDestroy } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { Redis } from 'ioredis';
import { MongoClient } from 'mongodb';
import { LoggerModule } from 'nestjs-pino';
import { AppConfigService } from './config/config.service.js';
import type { ICache } from './shared/domain/ports/cache.port.js';
import type { IEmailProvider } from './shared/domain/ports/email-provider.port.js';
import type { IJobQueue } from './shared/domain/ports/job-queue.port.js';
import type { IObjectStorage } from './shared/domain/ports/object-storage.port.js';
import type { ISolver } from './shared/domain/ports/solver.port.js';
import { CORE_TOKENS } from './shared/domain/ports/tokens.js';
import { MongoAuditLog } from './shared/infrastructure/adapters/audit-log.adapter.js';
import { SystemClock } from './shared/infrastructure/adapters/clock.adapter.js';
import { UlidGenerator } from './shared/infrastructure/adapters/id-generator.adapter.js';
import { MongoOutbox } from './shared/infrastructure/adapters/outbox.adapter.js';
import {
  EVENT_BUS_PORT,
  InProcessEventBus,
} from './platform-core/events/event-bus.js';
import { SocketIoBroadcaster } from './shared/infrastructure/adapters/realtime-broadcaster.adapter.js';
import { MongoUnitOfWork } from './shared/infrastructure/adapters/unit-of-work.adapter.js';
import {
  CacheModule,
  EmailModule,
  QueueModule,
  SolverModule,
  StorageModule,
} from './shared/infrastructure/core-modules.js';
import {
  HealthController,
  MONGO_CLIENT,
  REDIS_CLIENT,
} from './shared/presentation/health.controller.js';
import { IdempotencyInterceptor } from './shared/presentation/idempotency.interceptor.js';

export const CLOCK_PORT = CORE_TOKENS.CLOCK;
export const ID_GEN_PORT = CORE_TOKENS.ID_GEN;
export const UOW_PORT = CORE_TOKENS.UOW;
export const AUDIT_LOG_PORT = CORE_TOKENS.AUDIT_LOG;
export const OUTBOX_PORT = CORE_TOKENS.OUTBOX;
export const JOB_QUEUE_PORT = CORE_TOKENS.JOB_QUEUE;
export const EMAIL_PROVIDER_PORT = CORE_TOKENS.EMAIL_PROVIDER;
export const REALTIME_BROADCASTER_PORT = CORE_TOKENS.REALTIME_BROADCASTER;

export interface CoreAdapterOverrides {
  cache?: ICache;
  emailProvider?: IEmailProvider;
  solver?: ISolver;
  objectStorage?: IObjectStorage;
  jobQueue?: IJobQueue;
}

@Global()
@Module({})
export class CoreModule implements OnModuleDestroy {
  static forRoot(overrides: CoreAdapterOverrides = {}): DynamicModule {
    const cacheMod = CacheModule.forRootAsync(overrides.cache);
    const emailMod = EmailModule.forRootAsync(overrides.emailProvider);
    const solverMod = SolverModule.forRootAsync(overrides.solver);
    const storageMod = StorageModule.forRootAsync(overrides.objectStorage);
    const queueMod = QueueModule.forRootAsync(overrides.jobQueue);

    return {
      module: CoreModule,
      imports: [
        LoggerModule.forRootAsync({
          inject: [AppConfigService],
          useFactory: (config: AppConfigService) => ({
            pinoHttp: {
              level: config.app.logLevel,
              customProps: (req) => ({
                requestId: (req as unknown as { requestId?: string }).requestId,
              }),
            },
          }),
        }),
        ThrottlerModule.forRootAsync({
          inject: [AppConfigService],
          useFactory: (config: AppConfigService) => [
            {
              ttl: config.limits.rateLimitTtlMs,
              limit: config.limits.rateLimitMax,
            },
          ],
        }),
        cacheMod,
        emailMod,
        solverMod,
        storageMod,
        queueMod,
      ],
      controllers: [HealthController],
      providers: [
        {
          provide: MONGO_CLIENT,
          useFactory: async (config: AppConfigService) => {
            const client = new MongoClient(config.database.mongoUri, {
              serverSelectionTimeoutMS: 5000,
              maxPoolSize: config.database.maxPoolSize,
              minPoolSize: config.database.minPoolSize,
            });
            await client.connect().catch(() => {
              // Allow app boot in dev even if Mongo is still starting; /ready reports status
            });
            return client;
          },
          inject: [AppConfigService],
        },
        {
          provide: REDIS_CLIENT,
          useFactory: (config: AppConfigService) =>
            new Redis(config.redis.url, {
              lazyConnect: true,
              maxRetriesPerRequest: null,
            }),
          inject: [AppConfigService],
        },
        { provide: CLOCK_PORT, useClass: SystemClock },
        { provide: ID_GEN_PORT, useClass: UlidGenerator },
        {
          provide: UOW_PORT,
          useFactory: (client: MongoClient, idGen: UlidGenerator) =>
            new MongoUnitOfWork(client, idGen),
          inject: [MONGO_CLIENT, ID_GEN_PORT],
        },
        {
          provide: AUDIT_LOG_PORT,
          useFactory: (client: MongoClient, idGen: UlidGenerator, clock: SystemClock) =>
            new MongoAuditLog(client.db(), idGen, clock),
          inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
        },
        {
          provide: OUTBOX_PORT,
          useFactory: (client: MongoClient, idGen: UlidGenerator, clock: SystemClock) =>
            new MongoOutbox(client.db(), idGen, clock),
          inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
        },
        { provide: REALTIME_BROADCASTER_PORT, useClass: SocketIoBroadcaster },
        { provide: EVENT_BUS_PORT, useClass: InProcessEventBus },
        {
          provide: APP_INTERCEPTOR,
          useClass: IdempotencyInterceptor,
        },
      ],
      exports: [
        MONGO_CLIENT,
        REDIS_CLIENT,
        CLOCK_PORT,
        ID_GEN_PORT,
        UOW_PORT,
        AUDIT_LOG_PORT,
        OUTBOX_PORT,
        REALTIME_BROADCASTER_PORT,
        EVENT_BUS_PORT,
        cacheMod,
        emailMod,
        solverMod,
        storageMod,
        queueMod,
      ],
    };
  }

  async onModuleDestroy(): Promise<void> {
    // Lifecycle cleanup hook
  }
}
