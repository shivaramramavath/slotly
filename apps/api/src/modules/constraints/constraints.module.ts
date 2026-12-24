import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ConstraintsService } from './application/services/constraints.service.js';
import { CONSTRAINTS_TOKENS } from './application/interfaces/constraints.ports.js';
import { ConstraintsMongoRepository } from './infrastructure/persistence/repositories/constraints-mongo.repository.js';
import { ConstraintsController } from './presentation/http/controllers/constraints.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [ConstraintsController],
  providers: [
    { provide: CONSTRAINTS_TOKENS.REPO, useClass: ConstraintsMongoRepository },
    ConstraintsService,
  ],
  exports: [ConstraintsService],
})
export class ConstraintsModule {}
