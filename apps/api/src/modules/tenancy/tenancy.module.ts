import { Module } from '@nestjs/common';
import { ProjectsService } from '../projects/application/projects.service.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { StructureModule } from '../structure/structure.module.js';
import { TenancyLifecycleService } from './application/tenancy-lifecycle.service.js';
import { TenancyService } from './application/tenancy.service.js';
import { TENANCY_TOKENS } from './domain/ports.js';
import { TenancyController } from './presentation/tenancy.controller.js';

@Module({
  imports: [StructureModule, ProjectsModule],
  controllers: [TenancyController],
  providers: [
    {
      provide: TENANCY_TOKENS.FIRST_PROJECT_CREATOR,
      useExisting: ProjectsService,
    },
    TenancyLifecycleService,
    TenancyService,
  ],
  exports: [TenancyService],
})
export class TenancyModule {}
