import { Global, Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { AppConfigService } from '../../config/config.service.js';

@Global()
@Module({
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
  ],
  exports: [LoggerModule, ThrottlerModule],
})
export class ObservabilityModule {}
