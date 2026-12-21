import type { Db } from 'mongodb';
import type { Migration } from '../migrations.js';

export const migration0006Phase6Indexes: Migration = {
  id: '0006_phase6_constraints_validation_generation_indexes',
  async up(db: Db): Promise<void> {
    await db.collection('constraint_sets').createIndexes([
      { key: { institutionId: 1, projectId: 1, version: -1 } },
    ]);
    await db.collection('validation_runs').createIndexes([
      { key: { institutionId: 1, projectId: 1, createdAt: -1 } },
    ]);
    await db.collection('generation_runs').createIndexes([
      { key: { institutionId: 1, projectId: 1, createdAt: -1 } },
      { key: { institutionId: 1, runCode: 1 } },
    ]);
    await db.collection('timetable_versions').createIndexes([
      { key: { institutionId: 1, projectId: 1, createdAt: -1 } },
    ]);
  },
};
