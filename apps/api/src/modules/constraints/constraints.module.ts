import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ConstraintsService } from './application/constraints.service.js';
import { CONSTRAINTS_TOKENS } from './domain/ports.js';
import { ConstraintsMongoRepository } from './infrastructure/constraints-mongo.repository.js';
import { ConstraintsController } from './presentation/constraints.controller.js';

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
