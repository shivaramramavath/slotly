import { Global, Module } from '@nestjs/common';
import { MongoClient } from 'mongodb';
import { AppConfigService } from '../../config/config.service.js';
import { CORE_TOKENS } from '../../shared/application/interfaces/tokens.js';
import { ClockAdapterToken, IdGenAdapterToken } from './database.tokens.js';
import { MongoAuditLog } from './mongodb/audit-log.adapter.js';
import { MongoUnitOfWork } from './transactions/unit-of-work.adapter.js';
import type { IClock } from '../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../shared/application/interfaces/id-generator.port.js';

export const MONGO_CLIENT = Symbol('MONGO_CLIENT');

@Global()
@Module({
  providers: [
    {
      provide: MONGO_CLIENT,
      useFactory: async (config: AppConfigService) => {
        const client = new MongoClient(config.database.mongoUri, {
          serverSelectionTimeoutMS: 5000,
          maxPoolSize: config.database.maxPoolSize,
          minPoolSize: config.database.minPoolSize,
        });
        await client.connect().catch(() => {
          // Allow app boot in dev even if Mongo is still starting; /ready reports status
        });
        return client;
      },
      inject: [AppConfigService],
    },
    {
      provide: CORE_TOKENS.UOW,
      useFactory: (client: MongoClient, idGen: IIdGenerator) =>
        new MongoUnitOfWork(client, idGen),
      inject: [MONGO_CLIENT, IdGenAdapterToken],
    },
    {
      provide: CORE_TOKENS.AUDIT_LOG,
      useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
        new MongoAuditLog(client.db(), idGen, clock),
      inject: [MONGO_CLIENT, IdGenAdapterToken, ClockAdapterToken],
    },
  ],
  exports: [MONGO_CLIENT, CORE_TOKENS.UOW, CORE_TOKENS.AUDIT_LOG],
})
export class DatabaseModule {}
