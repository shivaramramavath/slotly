import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BlueprintModule } from '../blueprint/blueprint.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { ResourcesModule } from '../resources/resources.module.js';
import { EditorGateway } from '../timetables/presentation/websocket/editor.gateway.js';
import { TimetablesModule } from '../timetables/timetables.module.js';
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
