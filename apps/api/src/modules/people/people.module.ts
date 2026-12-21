import { Module } from '@nestjs/common';
import type { MongoClient } from 'mongodb';
import { CLOCK_PORT, ID_GEN_PORT } from '../../core.module.js';
import type { IClock } from '../../shared/domain/ports/clock.port.js';
import type { IIdGenerator } from '../../shared/domain/ports/id-generator.port.js';
import { MONGO_CLIENT } from '../../shared/presentation/health.controller.js';
import { PeopleService } from './application/people.service.js';
import { PEOPLE_TOKENS } from './domain/ports.js';
import { MongoPeopleRepository } from './infrastructure/people-mongo.repository.js';
import { PeopleController } from './presentation/people.controller.js';

@Module({
  controllers: [PeopleController],
  providers: [
    {
      provide: PEOPLE_TOKENS.PEOPLE_REPO,
      useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
        new MongoPeopleRepository(client.db(), idGen, clock),
      inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
    },
    PeopleService,
  ],
  exports: [PeopleService],
})
export class PeopleModule {}
