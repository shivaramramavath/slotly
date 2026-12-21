import type { CollectionIndexSpec, Migration } from '../migrations.js';

export const PHASE3_INDEX_SPECS: CollectionIndexSpec[] = [
  {
    collection: 'resources_faculty',
    indexes: [
      { key: { institutionId: 1, facultyId: 1 }, unique: true },
      { key: { institutionId: 1, department: 1, archivedAt: 1 } },
    ],
  },
  {
    collection: 'resources_subjects',
    indexes: [
      { key: { institutionId: 1, code: 1, programScope: 1, semester: 1 }, unique: true },
      { key: { institutionId: 1, department: 1, archivedAt: 1 } },
    ],
  },
  {
    collection: 'resources_rooms',
    indexes: [
      { key: { institutionId: 1, building: 1, number: 1 }, unique: true },
      { key: { institutionId: 1, type: 1, archivedAt: 1 } },
      { key: { institutionId: 1, fixedForSectionId: 1 }, sparse: true },
    ],
  },
  {
    collection: 'import_jobs',
    indexes: [{ key: { institutionId: 1, createdAt: -1 } }],
  },
  {
    collection: 'import_rows',
    indexes: [{ key: { institutionId: 1, importId: 1, rowNumber: 1 } }],
  },
];

export const phase3ResourceIndexesMigration: Migration = {
  id: '0004_phase3_resource_indexes',
  async up(db) {
    for (const spec of PHASE3_INDEX_SPECS) {
      await db.collection(spec.collection).createIndexes(spec.indexes);
    }
  },
};
