import { forwardRef, Module } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { ProjectsService, ProjectsModule } from '../projects/index.js';
import { StructureModule } from '../structure/index.js';
import { TenancyLifecycleService } from './application/use-cases/tenancy-lifecycle/tenancy-lifecycle.service.js';
import { TenancyService } from './application/services/tenancy.service.js';
import { TENANCY_TOKENS } from './tenancy.tokens.js';
import { TenancyController } from './presentation/http/controllers/tenancy.controller.js';

@Module({
  imports: [forwardRef(() => StructureModule), forwardRef(() => ProjectsModule)],
  controllers: [TenancyController],
  providers: [
    {
      provide: TENANCY_TOKENS.FIRST_PROJECT_CREATOR,
      useFactory: (ref: ModuleRef) => ref.get(ProjectsService, { strict: false }),
      inject: [ModuleRef],
    },
    TenancyLifecycleService,
    TenancyService,
  ],
  exports: [TenancyService],
})
export class TenancyModule {}
