import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/index.js';
import { BlueprintModule } from '../blueprint/index.js';
import { ProjectsModule } from '../projects/index.js';
import { ResourcesModule } from '../resources/index.js';
import { EditorGateway } from '../timetables/index.js';
import { TimetablesModule } from '../timetables/index.js';
import { PublishingLiveService } from './application/use-cases/publishing-live/publishing-live.service.js';
import { PublishingService } from './application/services/publishing.service.js';
import { PUBLISHING_TOKENS } from './publishing.tokens.js';
import { PublishMongoTransactionStore } from './infrastructure/persistence/repositories/publish-mongo.repository.js';
import { LiveGateway } from './presentation/websocket/live.gateway.js';
import { PublishingController } from './presentation/http/controllers/publishing.controller.js';

@Module({
  imports: [AuthModule, ProjectsModule, BlueprintModule, ResourcesModule, TimetablesModule],
  controllers: [PublishingController],
  providers: [
    { provide: PUBLISHING_TOKENS.TX_STORE, useClass: PublishMongoTransactionStore },
    { provide: PUBLISHING_TOKENS.EDITOR_CLOSER, useExisting: EditorGateway },
    LiveGateway,
    { provide: PUBLISHING_TOKENS.LIVE_NOTIFIER, useExisting: LiveGateway },
    PublishingLiveService,
    PublishingService,
  ],
  exports: [PublishingService],
})
export class PublishingModule {}
