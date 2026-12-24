import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BlueprintModule } from '../blueprint/blueprint.module.js';
import { ConstraintsModule } from '../constraints/constraints.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { ValidationModule } from '../validation/validation.module.js';
import { GenerationQueriesService } from './application/use-cases/generation-queries/generation-queries.service.js';
import { GenerationService } from './application/services/generation.service.js';
import { GENERATION_TOKENS } from './application/interfaces/generation.ports.js';
import {
  GenerationMongoRepository,
  RedisGenerationCancelSignal,
  RedisGenerationProgressPublisher,
  TimetableVersionsMongoRepository,
} from './infrastructure/persistence/repositories/generation-mongo.repository.js';
import { GenerationController } from './presentation/http/controllers/generation.controller.js';
import { GenerationGateway } from './presentation/websocket/generation.gateway.js';

@Module({
  imports: [
    AuthModule,
    ProjectsModule,
    BlueprintModule,
    ConstraintsModule,
    ValidationModule,
  ],
  controllers: [GenerationController],
  providers: [
    { provide: GENERATION_TOKENS.REPO, useClass: GenerationMongoRepository },
    {
      provide: GENERATION_TOKENS.TIMETABLE_VERSIONS_REPO,
      useClass: TimetableVersionsMongoRepository,
    },
    { provide: GENERATION_TOKENS.CANCEL_SIGNAL, useClass: RedisGenerationCancelSignal },
    {
      provide: GENERATION_TOKENS.PROGRESS_PUBLISHER,
      useClass: RedisGenerationProgressPublisher,
    },
    GenerationQueriesService,
    GenerationService,
    GenerationGateway,
  ],
  exports: [GenerationService],
})
export class GenerationModule {}
