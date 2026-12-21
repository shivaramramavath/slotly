import { Global, Module, type DynamicModule } from '@nestjs/common';
import { parseAppConfig, type AppConfig } from '@slotly/config';
import { APP_CONFIG_TOKEN, AppConfigService } from './config.service.js';

@Global()
@Module({})
export class AppConfigModule {
  static forRoot(override?: AppConfig): DynamicModule {
    return {
      module: AppConfigModule,
      providers: [
        {
          provide: APP_CONFIG_TOKEN,
          useFactory: () => override ?? parseAppConfig(),
        },
        AppConfigService,
      ],
      exports: [APP_CONFIG_TOKEN, AppConfigService],
    };
  }
}
