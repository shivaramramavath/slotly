import { Global, Module, type DynamicModule } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { AppConfigService } from '../../config/config.service.js';
import type { ISolver } from '../../shared/application/interfaces/solver.port.js';
import { CORE_TOKENS } from '../../shared/application/interfaces/tokens.js';
import { REDIS_CLIENT } from '../cache/cache.module.js';
import { InProcessSolverAdapter } from './solver-in-process.adapter.js';

@Global()
@Module({})
export class SolverModule {
  static forRootAsync(override?: ISolver): DynamicModule {
    return {
      module: SolverModule,
      providers: [
        override
          ? { provide: CORE_TOKENS.SOLVER, useValue: override }
          : {
              provide: CORE_TOKENS.SOLVER,
              useFactory: (config: AppConfigService, redis: Redis): ISolver =>
                new InProcessSolverAdapter(
                  {
                    poolSize: config.solver.poolSize,
                    maxQueueSize: config.solver.maxQueueSize,
                    maxPerInstitution: config.solver.maxPerInstitution,
                    workerMaxMemoryMb: config.solver.workerMaxMemoryMb,
                  },
                  redis,
                ),
              inject: [AppConfigService, REDIS_CLIENT],
            },
      ],
      exports: [CORE_TOKENS.SOLVER],
    };
  }
}
