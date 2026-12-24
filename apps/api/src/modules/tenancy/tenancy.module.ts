import { Module } from '@nestjs/common';
import { ProjectsService } from '../projects/application/services/projects.service.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { StructureModule } from '../structure/structure.module.js';
import { TenancyLifecycleService } from './application/use-cases/tenancy-lifecycle/tenancy-lifecycle.service.js';
import { TenancyService } from './application/services/tenancy.service.js';
import { TENANCY_TOKENS } from './tenancy.tokens.js';
import { TenancyController } from './presentation/http/controllers/tenancy.controller.js';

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
