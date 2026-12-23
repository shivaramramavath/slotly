import { Global, Module, type DynamicModule } from '@nestjs/common';
import type { MongoClient } from 'mongodb';
import { AppConfigService } from '../../config/config.service.js';
import type { IClock } from '../../shared/application/interfaces/clock.port.js';
import { EVENT_BUS_PORT } from '../../shared/application/interfaces/event-bus.port.js';
import type { IIdGenerator } from '../../shared/application/interfaces/id-generator.port.js';
import type { IJobQueue } from '../../shared/application/interfaces/job-queue.port.js';
import { CORE_TOKENS } from '../../shared/application/interfaces/tokens.js';
import { MONGO_CLIENT } from '../database/database.module.js';
import { BullMqJobQueue } from './bullmq/job-queue-bullmq.adapter.js';
import { InProcessEventBus } from './events/in-process-event-bus.js';
import { MongoOutbox } from './outbox/outbox.adapter.js';

@Global()
@Module({})
export class MessagingModule {
  static forRootAsync(queueOverride?: IJobQueue): DynamicModule {
    return {
      module: MessagingModule,
      providers: [
        queueOverride
          ? { provide: CORE_TOKENS.JOB_QUEUE, useValue: queueOverride }
          : {
              provide: CORE_TOKENS.JOB_QUEUE,
              useFactory: (config: AppConfigService) => {
                const url = new URL(config.redis.url);
                return new BullMqJobQueue({
                  host: url.hostname,
                  port: Number(url.port || 6379),
                  password: url.password || undefined,
                });
              },
              inject: [AppConfigService],
            },
        {
          provide: CORE_TOKENS.OUTBOX,
          useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
            new MongoOutbox(client.db(), idGen, clock),
          inject: [MONGO_CLIENT, CORE_TOKENS.ID_GEN, CORE_TOKENS.CLOCK],
        },
        { provide: EVENT_BUS_PORT, useClass: InProcessEventBus },
      ],
      exports: [CORE_TOKENS.JOB_QUEUE, CORE_TOKENS.OUTBOX, EVENT_BUS_PORT],
    };
  }
}
