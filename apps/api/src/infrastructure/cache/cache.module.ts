import { Global, Module, type DynamicModule } from '@nestjs/common';
import { Redis } from 'ioredis';
import { AppConfigService } from '../../config/config.service.js';
import type { ICache } from '../../shared/application/interfaces/cache.port.js';
import { CORE_TOKENS } from '../../shared/application/interfaces/tokens.js';
import { RedisCache } from './redis/cache-redis.adapter.js';

export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

@Global()
@Module({})
export class CacheModule {
  static forRootAsync(override?: ICache): DynamicModule {
    return {
      module: CacheModule,
      providers: [
        {
          provide: REDIS_CLIENT,
          useFactory: (config: AppConfigService) =>
            new Redis(config.redis.url, {
              lazyConnect: true,
              maxRetriesPerRequest: null,
            }),
          inject: [AppConfigService],
        },
        override
          ? { provide: CORE_TOKENS.CACHE, useValue: override }
          : {
              provide: CORE_TOKENS.CACHE,
              useFactory: (redis: Redis) => new RedisCache(redis),
              inject: [REDIS_CLIENT],
            },
      ],
      exports: [REDIS_CLIENT, CORE_TOKENS.CACHE],
    };
  }
}
