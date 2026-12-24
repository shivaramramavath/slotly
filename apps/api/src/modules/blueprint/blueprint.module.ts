import { forwardRef, Module } from '@nestjs/common';
import type { MongoClient } from 'mongodb';
import { CLOCK_PORT, ID_GEN_PORT } from '../../shared/application/interfaces/tokens.js';
import type { IClock } from '../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../shared/application/interfaces/id-generator.port.js';
import { MONGO_CLIENT } from '../../infrastructure/database/database.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { BlueprintAssistService } from './application/use-cases/blueprint-assist/blueprint-assist.service.js';
import { BlueprintGraphService } from './application/use-cases/blueprint-graph/blueprint-graph.service.js';
import { BlueprintService } from './application/services/blueprint.service.js';
import { BLUEPRINT_TOKENS } from './application/interfaces/blueprint.ports.js';
import {
  ResourceInheritanceService,
  ResourceOverrideService,
  ResourcePropagationService,
  ResourceValidationService,
} from './domain/resource-inheritance.service.js';
import { RoomAllocationService } from './domain/room-allocation.service.js';
import { ResourceManagementService } from './application/use-cases/resource-management/resource-management.service.js';
import { BlueprintCacheService } from './infrastructure/cache/blueprint-cache.service.js';
import { MongoBlueprintRepository } from './infrastructure/persistence/repositories/blueprint-mongo.repository.js';
import { BlueprintController } from './presentation/http/controllers/blueprint.controller.js';
import { BlueprintGateway } from './presentation/websocket/blueprint.gateway.js';

@Module({
  imports: [forwardRef(() => ProjectsModule)],
  controllers: [BlueprintController],
  providers: [
    {
      provide: BLUEPRINT_TOKENS.BLUEPRINT_REPO,
      useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
        new MongoBlueprintRepository(client.db(), idGen, clock),
      inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
    },
    BlueprintCacheService,
    {
      provide: BLUEPRINT_TOKENS.BLUEPRINT_CACHE,
      useExisting: BlueprintCacheService,
    },
    BlueprintAssistService,
    BlueprintGraphService,
    BlueprintService,
    RoomAllocationService,
    ResourceInheritanceService,
    ResourcePropagationService,
    ResourceOverrideService,
    ResourceValidationService,
    ResourceManagementService,
    BlueprintGateway,
  ],
  exports: [
    BlueprintService,
    BlueprintGraphService,
    BlueprintCacheService,
    RoomAllocationService,
    ResourceInheritanceService,
    ResourcePropagationService,
    ResourceOverrideService,
    ResourceValidationService,
    ResourceManagementService,
  ],
})
export class BlueprintModule {}
