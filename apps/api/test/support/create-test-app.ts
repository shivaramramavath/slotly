import { MiddlewareConsumer, Module, type NestModule, type Type } from '@nestjs/common';
import type { AppConfig } from '@slotly/config';
import { FEATURE_MODULES } from '../../src/app.module.js';
import { AppConfigModule } from '../../src/config/config.module.js';
import { HealthModule } from '../../src/health/health.module.js';
import {
  InfrastructureModule,
  type InfrastructureOverrides,
} from '../../src/infrastructure/infrastructure.module.js';
import { AiModule } from '../../src/modules/ai/ai.module.js';
import type { ILlmProvider } from '../../src/modules/ai/application/interfaces/llm-provider.port.js';
import { RequestIdMiddleware } from '../../src/shared/common/middleware/request-id.middleware.js';

export interface TestAppOverrides extends InfrastructureOverrides {
  config?: AppConfig;
  llmProvider?: ILlmProvider;
}

export function createTestAppModule(overrides: TestAppOverrides = {}): Type<NestModule> {
  @Module({
    imports: [
      AppConfigModule.forRoot(overrides.config),
      InfrastructureModule.forRoot(overrides),
      HealthModule,
      AiModule.forRoot(overrides.llmProvider),
      ...FEATURE_MODULES,
    ],
  })
  class TestAppModule implements NestModule {
    configure(consumer: MiddlewareConsumer): void {
      consumer.apply(RequestIdMiddleware).forRoutes('*');
    }
  }

  return TestAppModule;
}
