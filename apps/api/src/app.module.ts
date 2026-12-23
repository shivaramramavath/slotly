import { MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import type { AppConfig } from '@slotly/config';
import { AppConfigModule } from './config/config.module.js';
import { HealthModule } from './health/health.module.js';
import { InfrastructureModule } from './infrastructure/infrastructure.module.js';
import { AiModule } from './modules/ai/ai.module.js';
import { AnalyticsModule } from './modules/analytics/analytics.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BlueprintModule } from './modules/blueprint/blueprint.module.js';
import { ConstraintsModule } from './modules/constraints/constraints.module.js';
import { GenerationModule } from './modules/generation/generation.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { PeopleModule } from './modules/people/people.module.js';
import { PlatformModule } from './modules/platform/platform.module.js';
import { ProjectsModule } from './modules/projects/projects.module.js';
import { PublishingModule } from './modules/publishing/publishing.module.js';
import { ResourcesModule } from './modules/resources/resources.module.js';
import { StructureModule } from './modules/structure/structure.module.js';
import { TenancyModule } from './modules/tenancy/tenancy.module.js';
import { TimetablesModule } from './modules/timetables/timetables.module.js';
import { ValidationModule } from './modules/validation/validation.module.js';
import { RequestIdMiddleware } from './shared/common/middleware/request-id.middleware.js';

export const FEATURE_MODULES = [
  AuthModule,
  NotificationsModule,
  StructureModule,
  TenancyModule,
  PeopleModule,
  ResourcesModule,
  ProjectsModule,
  BlueprintModule,
  ConstraintsModule,
  ValidationModule,
  GenerationModule,
  TimetablesModule,
  PublishingModule,
  AnalyticsModule,
  PlatformModule,
  AuditModule,
];

@Module({
  imports: [
    AppConfigModule.forRoot(),
    InfrastructureModule.forRoot(),
    HealthModule,
    AiModule.forRoot(),
    ...FEATURE_MODULES,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}

export type { AppConfig };
