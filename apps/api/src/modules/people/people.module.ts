import { Module } from '@nestjs/common';
import type { MongoClient } from 'mongodb';
import { CLOCK_PORT, ID_GEN_PORT } from '../../shared/application/interfaces/tokens.js';
import type { IClock } from '../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../shared/application/interfaces/id-generator.port.js';
import { MONGO_CLIENT } from '../../infrastructure/database/database.module.js';
import { PeopleService } from './application/services/people.service.js';
import { PEOPLE_TOKENS } from './people.tokens.js';
import { MongoPeopleRepository } from './infrastructure/persistence/repositories/people-mongo.repository.js';
import { PeopleController } from './presentation/http/controllers/people.controller.js';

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
