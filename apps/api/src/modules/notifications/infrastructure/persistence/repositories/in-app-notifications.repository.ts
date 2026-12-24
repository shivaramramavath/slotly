import { Inject, Injectable } from '@nestjs/common';
import type { NotificationFilter } from '@slotly/contracts';
import type { MongoClient } from 'mongodb';
import { BaseRepository } from '../../../../../infrastructure/database/mongodb/base.repository.js';
import { MONGO_CLIENT } from '../../../../../infrastructure/database/database.module.js';
import type {
  IInAppNotificationsRepository,
  InAppNotificationEntity,
} from '../../../application/interfaces/notifications.ports.js';

@Injectable()
export class InAppNotificationsMongoRepository
  extends BaseRepository<InAppNotificationEntity>
  implements IInAppNotificationsRepository
{
  constructor(@Inject(MONGO_CLIENT) client: MongoClient) {
    super(client.db(), 'notifications');
  }

  async create(
    doc: Omit<
      InAppNotificationEntity,
      '_id' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<InAppNotificationEntity> {
    return this.insert(doc.institutionId, doc);
  }

  async listForUser(
    institutionId: string,
    userId: string,
    filter: NotificationFilter,
  ): Promise<InAppNotificationEntity[]> {
    const query: Record<string, unknown> = { institutionId, userId, deletedAt: null };
    if (filter === 'unread') query.readAt = null;
    else if (filter !== 'all') query.category = filter;
    return this.col.find(query).sort({ createdAt: -1 }).limit(100).toArray();
  }

  async markRead(institutionId: string, userId: string, id: string, now: Date): Promise<void> {
    await this.col.updateOne(
      { institutionId, userId, _id: id, deletedAt: null },
      { $set: { readAt: now, updatedAt: now } },
    );
  }

  async markAllRead(institutionId: string, userId: string, now: Date): Promise<void> {
    await this.col.updateMany(
      { institutionId, userId, readAt: null, deletedAt: null },
      { $set: { readAt: now, updatedAt: now } },
    );
  }
}
