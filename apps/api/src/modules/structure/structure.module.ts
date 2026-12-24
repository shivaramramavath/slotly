import { Module } from '@nestjs/common';
import type { MongoClient } from 'mongodb';
import { CLOCK_PORT, ID_GEN_PORT } from '../../shared/application/interfaces/tokens.js';
import type { IClock } from '../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../shared/application/interfaces/id-generator.port.js';
import { MONGO_CLIENT } from '../../infrastructure/database/database.module.js';
import {
  NoopUsedNodeChecker,
  STRUCTURE_REPO,
  StructureService,
  USED_NODE_CHECKER,
} from './application/services/structure.service.js';
import { StructureRepository } from './infrastructure/persistence/repositories/structure.repository.js';
import { StructureController } from './presentation/http/controllers/structure.controller.js';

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
