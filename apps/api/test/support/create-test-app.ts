import { MiddlewareConsumer, Module, type NestModule, type Type } from '@nestjs/common';
import type { AppConfig } from '@slotly/config';
import { FEATURE_MODULES } from '../../src/app.module.js';
import { AppConfigModule } from '../../src/config/config.module.js';
import { CoreModule, type CoreAdapterOverrides } from '../../src/core.module.js';
import { AiModule } from '../../src/modules/ai/ai.module.js';
import type { ILlmProvider } from '../../src/modules/ai/domain/llm-provider.port.js';
import { RequestIdMiddleware } from '../../src/shared/presentation/request-id.middleware.js';

export interface TestAppOverrides extends CoreAdapterOverrides {
  config?: AppConfig;
  llmProvider?: ILlmProvider;
}

export function createTestAppModule(overrides: TestAppOverrides = {}): Type<NestModule> {
  @Module({
    imports: [
      AppConfigModule.forRoot(overrides.config),
      CoreModule.forRoot(overrides),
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
