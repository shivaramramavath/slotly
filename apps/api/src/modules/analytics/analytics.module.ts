import { Module } from '@nestjs/common';
import { AnalyticsService } from './application/analytics.service.js';
import { ANALYTICS_TOKENS } from './domain/ports.js';
import { AnalyticsMongoReadStore } from './infrastructure/analytics-mongo.repository.js';
import { AnalyticsController } from './presentation/analytics.controller.js';

@Module({
  controllers: [AnalyticsController],
  providers: [
    { provide: ANALYTICS_TOKENS.READ_STORE, useClass: AnalyticsMongoReadStore },
    AnalyticsService,
  ],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
