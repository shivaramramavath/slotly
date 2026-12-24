import { forwardRef, Module } from '@nestjs/common';
import type { MongoClient } from 'mongodb';
import { CLOCK_PORT, ID_GEN_PORT } from '../../shared/application/interfaces/tokens.js';
import type { IClock } from '../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../shared/application/interfaces/id-generator.port.js';
import { MONGO_CLIENT } from '../../infrastructure/database/database.module.js';
import { BlueprintService } from '../blueprint/application/services/blueprint.service.js';
import { BlueprintModule } from '../blueprint/blueprint.module.js';
import { ResourcesModule } from '../resources/resources.module.js';
import { StructureModule } from '../structure/structure.module.js';
import { ProjectSnapshotBuilder } from './application/use-cases/build-snapshot/project-snapshot.builder.js';
import { ProjectsService } from './application/services/projects.service.js';
import { PROJECTS_TOKENS } from './projects.tokens.js';
import {
  MongoProjectsRepository,
  MongoTemplatesRepository,
} from './infrastructure/persistence/repositories/projects-mongo.repository.js';
import { ProjectsController } from './presentation/http/controllers/projects.controller.js';

@Module({
  imports: [StructureModule, ResourcesModule, forwardRef(() => BlueprintModule)],
  controllers: [ProjectsController],
  providers: [
    {
      provide: PROJECTS_TOKENS.PROJECTS_REPO,
      useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
        new MongoProjectsRepository(client.db(), idGen, clock),
      inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
    },
    {
      provide: PROJECTS_TOKENS.TEMPLATES_REPO,
      useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
        new MongoTemplatesRepository(client.db(), idGen, clock),
      inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
    },
    {
      provide: PROJECTS_TOKENS.BLUEPRINT_INITIALIZER,
      useExisting: BlueprintService,
    },
    ProjectSnapshotBuilder,
    ProjectsService,
  ],
  exports: [PROJECTS_TOKENS.PROJECTS_REPO, ProjectsService],
})
export class ProjectsModule {}
