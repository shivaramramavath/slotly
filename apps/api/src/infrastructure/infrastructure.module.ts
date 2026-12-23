import { Global, Module, type DynamicModule, type OnModuleDestroy } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import type { ICache } from '../shared/application/interfaces/cache.port.js';
import type { IEmailProvider } from '../shared/application/interfaces/email-provider.port.js';
import type { IJobQueue } from '../shared/application/interfaces/job-queue.port.js';
import type { IObjectStorage } from '../shared/application/interfaces/object-storage.port.js';
import type { ISolver } from '../shared/application/interfaces/solver.port.js';
import { CORE_TOKENS } from '../shared/application/interfaces/tokens.js';
import { IdempotencyInterceptor } from '../shared/common/interceptors/idempotency.interceptor.js';
import { SystemClock } from '../shared/common/utils/clock.adapter.js';
import { UlidGenerator } from '../shared/common/utils/id-generator.adapter.js';
import { CacheModule, REDIS_CLIENT } from './cache/cache.module.js';
import { DatabaseModule, MONGO_CLIENT } from './database/database.module.js';
import { EmailModule } from './email/email.module.js';
import { MessagingModule } from './messaging/messaging.module.js';
import { ObservabilityModule } from './observability/observability.module.js';
import { SolverModule } from './solver/solver.module.js';
import { StorageModule } from './storage/storage.module.js';
import { WebsocketModule } from './websocket/websocket.module.js';

export { MONGO_CLIENT, REDIS_CLIENT };

export interface InfrastructureOverrides {
  cache?: ICache;
  emailProvider?: IEmailProvider;
  solver?: ISolver;
  objectStorage?: IObjectStorage;
  jobQueue?: IJobQueue;
}

@Global()
@Module({})
export class InfrastructureModule implements OnModuleDestroy {
  static forRoot(overrides: InfrastructureOverrides = {}): DynamicModule {
    const cacheMod = CacheModule.forRootAsync(overrides.cache);
    const emailMod = EmailModule.forRootAsync(overrides.emailProvider);
    const solverMod = SolverModule.forRootAsync(overrides.solver);
    const storageMod = StorageModule.forRootAsync(overrides.objectStorage);
    const messagingMod = MessagingModule.forRootAsync(overrides.jobQueue);

    return {
      module: InfrastructureModule,
      imports: [
        ObservabilityModule,
        DatabaseModule,
        cacheMod,
        emailMod,
        solverMod,
        storageMod,
        messagingMod,
        WebsocketModule,
      ],
      providers: [
        { provide: CORE_TOKENS.CLOCK, useClass: SystemClock },
        { provide: CORE_TOKENS.ID_GEN, useClass: UlidGenerator },
        { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
      ],
      exports: [
        ObservabilityModule,
        DatabaseModule,
        cacheMod,
        emailMod,
        solverMod,
        storageMod,
        messagingMod,
        WebsocketModule,
        CORE_TOKENS.CLOCK,
        CORE_TOKENS.ID_GEN,
      ],
    };
  }

  async onModuleDestroy(): Promise<void> {
    // Lifecycle cleanup handled by capability adapters
  }
}
