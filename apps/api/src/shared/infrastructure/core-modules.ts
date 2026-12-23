import { Module, type DynamicModule } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { AppConfigService } from '../../config/config.service.js';
import type { ICache } from '../domain/ports/cache.port.js';
import type { IEmailProvider } from '../domain/ports/email-provider.port.js';
import type { IJobQueue } from '../domain/ports/job-queue.port.js';
import type { IObjectStorage } from '../domain/ports/object-storage.port.js';
import type { ISolver } from '../domain/ports/solver.port.js';
import { CORE_TOKENS } from '../domain/ports/tokens.js';
import { REDIS_CLIENT } from '../presentation/health.controller.js';
import { CACHE_PORT } from '../presentation/idempotency.interceptor.js';
import { RedisCache } from './adapters/cache-redis.adapter.js';
import { BrevoEmailAdapter } from './adapters/email-brevo.adapter.js';
import { NodemailerEmailAdapter } from './adapters/email-nodemailer.adapter.js';
import { BullMqJobQueue } from './adapters/job-queue-bullmq.adapter.js';
import { MinioObjectStorageAdapter } from './adapters/object-storage-minio.adapter.js';
import { InProcessSolverAdapter } from './adapters/solver-in-process.adapter.js';

@Module({})
export class CacheModule {
  static forRootAsync(override?: ICache): DynamicModule {
    return {
      module: CacheModule,
      providers: [
        override
          ? { provide: CACHE_PORT, useValue: override }
          : {
              provide: CACHE_PORT,
              useFactory: (redis: Redis) => new RedisCache(redis),
              inject: [REDIS_CLIENT],
            },
      ],
      exports: [CACHE_PORT],
    };
  }
}

@Module({})
export class EmailModule {
  static forRootAsync(override?: IEmailProvider): DynamicModule {
    return {
      module: EmailModule,
      providers: [
        override
          ? { provide: CORE_TOKENS.EMAIL_PROVIDER, useValue: override }
          : {
              provide: CORE_TOKENS.EMAIL_PROVIDER,
              useFactory: (config: AppConfigService): IEmailProvider => {
                if (config.app.nodeEnv !== 'production' && config.mail.transport === 'smtp') {
                  return new NodemailerEmailAdapter({
                    host: config.mail.smtpHost,
                    port: config.mail.smtpPort,
                    secure: config.mail.smtpSecure,
                    user: config.mail.smtpUser,
                    pass: config.mail.smtpPass,
                    senderEmail: config.mail.senderEmail,
                    senderName: config.mail.senderName,
                  });
                }
                return new BrevoEmailAdapter({
                  apiKey: config.mail.brevoApiKey ?? '',
                  senderEmail: config.mail.senderEmail,
                  senderName: config.mail.senderName,
                });
              },
              inject: [AppConfigService],
            },
      ],
      exports: [CORE_TOKENS.EMAIL_PROVIDER],
    };
  }
}

@Module({})
export class SolverModule {
  static forRootAsync(override?: ISolver): DynamicModule {
    return {
      module: SolverModule,
      providers: [
        override
          ? { provide: CORE_TOKENS.SOLVER, useValue: override }
          : {
              provide: CORE_TOKENS.SOLVER,
              useFactory: (config: AppConfigService, redis: Redis): ISolver =>
                new InProcessSolverAdapter(
                  {
                    poolSize: config.solver.poolSize,
                    maxQueueSize: config.solver.maxQueueSize,
                    maxPerInstitution: config.solver.maxPerInstitution,
                    workerMaxMemoryMb: config.solver.workerMaxMemoryMb,
                  },
                  redis,
                ),
              inject: [AppConfigService, REDIS_CLIENT],
            },
      ],
      exports: [CORE_TOKENS.SOLVER],
    };
  }
}

@Module({})
export class StorageModule {
  static forRootAsync(override?: IObjectStorage): DynamicModule {
    return {
      module: StorageModule,
      providers: [
        override
          ? { provide: CORE_TOKENS.OBJECT_STORAGE, useValue: override }
          : {
              provide: CORE_TOKENS.OBJECT_STORAGE,
              useFactory: (config: AppConfigService) =>
                new MinioObjectStorageAdapter({
                  endpoint: config.storage.endpoint,
                  bucket: config.storage.bucket,
                  accessKey: config.storage.accessKey,
                  secretKey: config.storage.secretKey,
                }),
              inject: [AppConfigService],
            },
      ],
      exports: [CORE_TOKENS.OBJECT_STORAGE],
    };
  }
}

@Module({})
export class QueueModule {
  static forRootAsync(override?: IJobQueue): DynamicModule {
    return {
      module: QueueModule,
      providers: [
        override
          ? { provide: CORE_TOKENS.JOB_QUEUE, useValue: override }
          : {
              provide: CORE_TOKENS.JOB_QUEUE,
              useFactory: (config: AppConfigService) => {
                const url = new URL(config.redis.url);
                return new BullMqJobQueue({
                  host: url.hostname,
                  port: Number(url.port || 6379),
                });
              },
              inject: [AppConfigService],
            },
      ],
      exports: [CORE_TOKENS.JOB_QUEUE],
    };
  }
}
