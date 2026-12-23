import type { Db } from 'mongodb';
import type { Migration } from '../migrations.js';

export const migration0007TimetablesPublishingIndexes: Migration = {
  id: '0007_timetables_and_publishing_indexes',
  async up(db: Db): Promise<void> {
    await db.collection('tt_ops').createIndexes([
      { key: { institutionId: 1, draftId: 1, seq: 1 }, unique: true },
      { key: { institutionId: 1, projectId: 1, createdAt: -1 } },
    ]);
    await db.collection('timetable_snapshots').createIndexes([
      { key: { institutionId: 1, projectId: 1, versionId: 1 } },
    ]);
    await db.collection('timetable_locks').createIndexes([
      { key: { institutionId: 1, draftId: 1 } },
    ]);
    await db.collection('public_share_links').createIndexes([
      { key: { institutionId: 1, projectId: 1 } },
      { key: { tokenHash: 1 }, unique: true, sparse: true },
    ]);
  },
};
