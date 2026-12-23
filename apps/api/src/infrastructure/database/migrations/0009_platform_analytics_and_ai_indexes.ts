import type { Db } from 'mongodb';
import type { Migration } from '../migrations.js';

export const migration0009PlatformAnalyticsAiIndexes: Migration = {
  id: '0009_platform_analytics_and_ai_indexes',
  async up(db: Db): Promise<void> {
    await db.collection('support_tickets').createIndexes([
      { key: { status: 1, createdAt: -1 } },
      { key: { institutionId: 1, createdAt: -1 } },
    ]);
    await db.collection('analytics_events').createIndexes([
      { key: { institutionId: 1, kind: 1, createdAt: -1 } },
    ]);
    await db.collection('ai_threads').createIndexes([
      { key: { institutionId: 1, projectId: 1, updatedAt: -1 } },
    ]);
    await db.collection('ai_proposals').createIndexes([
      { key: { institutionId: 1, blueprintId: 1, status: 1 } },
    ]);
  },
};
