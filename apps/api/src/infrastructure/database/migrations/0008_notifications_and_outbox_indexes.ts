import type { Db } from 'mongodb';
import type { Migration } from '../migrations.js';

export const migration0008NotificationsOutboxIndexes: Migration = {
  id: '0008_notifications_and_outbox_indexes',
  async up(db: Db): Promise<void> {
    await db.collection('notifications').createIndexes([
      { key: { institutionId: 1, userId: 1, createdAt: -1 } },
      { key: { institutionId: 1, userId: 1, readAt: 1 } },
    ]);
    await db.collection('notification_preferences').createIndexes([
      { key: { institutionId: 1, userId: 1 }, unique: true },
    ]);
    await db.collection('outbox').createIndexes([
      { key: { status: 1, nextAttemptAt: 1 } },
      { key: { institutionId: 1, createdAt: -1 } },
    ]);
    await db.collection('email_suppressions').createIndexes([
      { key: { email: 1 }, unique: true },
    ]);
  },
};
