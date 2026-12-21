import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PlatformService } from './application/platform.service.js';
import { PLATFORM_TOKENS } from './domain/ports.js';
import { PlatformMongoStore } from './infrastructure/platform-mongo.repository.js';
import { PlatformController } from './presentation/platform.controller.js';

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
