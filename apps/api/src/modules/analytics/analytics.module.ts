import { Module } from '@nestjs/common';
import { AnalyticsService } from './application/services/analytics.service.js';
import { ANALYTICS_TOKENS } from './analytics.tokens.js';
import { AnalyticsMongoReadStore } from './infrastructure/persistence/repositories/analytics-mongo.repository.js';
import { AnalyticsController } from './presentation/http/controllers/analytics.controller.js';

@Module({
  controllers: [AnalyticsController],
  providers: [
    { provide: ANALYTICS_TOKENS.READ_STORE, useClass: AnalyticsMongoReadStore },
    AnalyticsService,
  ],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
