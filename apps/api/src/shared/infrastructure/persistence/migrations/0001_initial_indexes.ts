import type { CollectionIndexSpec, Migration } from '../migrations.js';

export const CORE_INDEX_SPECS: CollectionIndexSpec[] = [
  {
    collection: 'audit_logs',
    indexes: [{ key: { institutionId: 1, createdAt: -1 } }],
  },
  {
    collection: 'outbox',
    indexes: [{ key: { status: 1, nextAttemptAt: 1 } }, { key: { institutionId: 1, createdAt: -1 } }],
  },
  {
    collection: 'idempotency_keys',
    indexes: [{ key: { expiresAt: 1 }, expireAfterSeconds: 0 }],
  },
];

export const initialIndexesMigration: Migration = {
  id: '0001_initial_indexes',
  async up(db) {
    for (const spec of CORE_INDEX_SPECS) {
      await db.collection(spec.collection).createIndexes(spec.indexes);
    }
  },
};
