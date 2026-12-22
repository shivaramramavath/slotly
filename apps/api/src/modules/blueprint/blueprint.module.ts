import { forwardRef, Module } from '@nestjs/common';
import type { MongoClient } from 'mongodb';
import { CLOCK_PORT, ID_GEN_PORT } from '../../core.module.js';
import type { IClock } from '../../shared/domain/ports/clock.port.js';
import type { IIdGenerator } from '../../shared/domain/ports/id-generator.port.js';
import { MONGO_CLIENT } from '../../shared/presentation/health.controller.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { BlueprintAssistService } from './application/blueprint-assist.service.js';
import { BlueprintGraphService } from './application/blueprint-graph.service.js';
import { BlueprintService } from './application/blueprint.service.js';
import { BLUEPRINT_TOKENS } from './domain/ports.js';
import { RoomAllocationService } from './domain/room-allocation.service.js';
import { BlueprintCacheService } from './infrastructure/blueprint-cache.service.js';
import { MongoBlueprintRepository } from './infrastructure/blueprint-mongo.repository.js';
import { BlueprintController } from './presentation/blueprint.controller.js';
import { BlueprintGateway } from './presentation/blueprint.gateway.js';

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
    BlueprintGateway,
  ],
  exports: [BlueprintService, BlueprintGraphService, BlueprintCacheService, RoomAllocationService],
})
export class BlueprintModule {}
