import { Module } from '@nestjs/common';
import type { MongoClient } from 'mongodb';
import { CLOCK_PORT, ID_GEN_PORT } from '../../core.module.js';
import type { IClock } from '../../shared/domain/ports/clock.port.js';
import type { IIdGenerator } from '../../shared/domain/ports/id-generator.port.js';
import { MONGO_CLIENT } from '../../shared/presentation/health.controller.js';
import {
  NoopUsedNodeChecker,
  STRUCTURE_REPO,
  StructureService,
  USED_NODE_CHECKER,
} from './application/structure.service.js';
import { StructureRepository } from './infrastructure/structure.repository.js';
import { StructureController } from './presentation/structure.controller.js';

@Module({
  controllers: [StructureController],
  providers: [
    {
      provide: STRUCTURE_REPO,
      useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
        new StructureRepository(client.db(), idGen, clock),
      inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
    },
    {
      provide: USED_NODE_CHECKER,
      useClass: NoopUsedNodeChecker,
    },
    StructureService,
  ],
  exports: [STRUCTURE_REPO, StructureService],
})
export class StructureModule {}
