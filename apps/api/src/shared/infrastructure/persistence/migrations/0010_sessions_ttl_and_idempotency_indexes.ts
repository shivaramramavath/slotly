import type { Db } from 'mongodb';
import type { Migration } from '../migrations.js';

export const migration0010SessionsIdempotencyIndexes: Migration = {
  id: '0010_sessions_ttl_and_idempotency_indexes',
  async up(db: Db): Promise<void> {
    await db.collection('sessions').createIndexes([
      { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
      { key: { userId: 1, familyId: 1 } },
    ]);
    await db.collection('idempotency_keys').createIndexes([
      { key: { institutionId: 1, key: 1 }, unique: true },
      { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    ]);
  },
};
