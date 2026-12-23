import { Module } from '@nestjs/common';
import type { MongoClient } from 'mongodb';
import { CLOCK_PORT, ID_GEN_PORT } from '../../shared/application/interfaces/tokens.js';
import type { IClock } from '../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../shared/application/interfaces/id-generator.port.js';
import { MONGO_CLIENT } from '../../infrastructure/database/database.module.js';
import { NotificationCenterService } from './application/notification-center.service.js';
import { NOTIFICATIONS_TOKENS } from './domain/ports.js';
import { InAppNotificationsMongoRepository } from './infrastructure/in-app-notifications.repository.js';
import { EmailLogRepository, SuppressionListRepository } from './infrastructure/repositories.js';
import { BrevoWebhookController, EMAIL_LOG_REPO, SUPPRESSION_REPO } from './presentation/brevo-webhook.controller.js';
import { NotificationsController } from './presentation/notifications.controller.js';
import { UserGateway } from './presentation/user.gateway.js';

@Module({
  controllers: [BrevoWebhookController, NotificationsController],
  providers: [
    {
      provide: EMAIL_LOG_REPO,
      useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
        new EmailLogRepository(client.db(), idGen, clock),
      inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
    },
    {
      provide: SUPPRESSION_REPO,
      useFactory: (client: MongoClient, idGen: IIdGenerator, clock: IClock) =>
        new SuppressionListRepository(client.db(), idGen, clock),
      inject: [MONGO_CLIENT, ID_GEN_PORT, CLOCK_PORT],
    },
    { provide: NOTIFICATIONS_TOKENS.IN_APP_REPO, useClass: InAppNotificationsMongoRepository },
    UserGateway,
    { provide: NOTIFICATIONS_TOKENS.USER_NOTIFIER, useExisting: UserGateway },
    NotificationCenterService,
  ],
  exports: [EMAIL_LOG_REPO, SUPPRESSION_REPO, NotificationCenterService],
})
export class NotificationsModule {}
