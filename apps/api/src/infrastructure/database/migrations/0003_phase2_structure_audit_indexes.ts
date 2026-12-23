import type { CollectionIndexSpec, Migration } from '../migrations.js';

export const PHASE2_INDEX_SPECS: CollectionIndexSpec[] = [
  {
    collection: 'institution_structures',
    indexes: [{ key: { institutionId: 1 }, unique: true }],
  },
  {
    collection: 'export_jobs',
    indexes: [{ key: { institutionId: 1, createdAt: -1 } }],
  },
  {
    collection: 'institutions',
    indexes: [{ key: { status: 1, deleteGraceUntil: 1 } }],
  },
];

export const phase2StructureAuditIndexesMigration: Migration = {
  id: '0003_phase2_structure_audit_indexes',
  async up(db) {
    for (const spec of PHASE2_INDEX_SPECS) {
      await db.collection(spec.collection).createIndexes(spec.indexes);
    }
  },
};
