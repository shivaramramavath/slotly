import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BlueprintModule } from '../blueprint/blueprint.module.js';
import { ConstraintsModule } from '../constraints/constraints.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { ValidationService } from './application/validation.service.js';
import { VALIDATION_TOKENS } from './domain/ports.js';
import { ValidationMongoRepository } from './infrastructure/validation-mongo.repository.js';
import { ValidationController } from './presentation/validation.controller.js';

@Module({
  imports: [AuthModule, ProjectsModule, BlueprintModule, ConstraintsModule],
  controllers: [ValidationController],
  providers: [
    { provide: VALIDATION_TOKENS.REPO, useClass: ValidationMongoRepository },
    ValidationService,
  ],
  exports: [ValidationService],
})
export class ValidationModule {}
