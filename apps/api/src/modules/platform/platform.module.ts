import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/index.js';
import { PlatformService } from './application/services/platform.service.js';
import { PLATFORM_TOKENS } from './platform.tokens.js';
import { PlatformMongoStore } from './infrastructure/persistence/repositories/platform-mongo.repository.js';
import { PlatformController } from './presentation/http/controllers/platform.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [PlatformController],
  providers: [
    { provide: PLATFORM_TOKENS.STORE, useClass: PlatformMongoStore },
    PlatformService,
  ],
  exports: [PlatformService],
})
export class PlatformModule {}
