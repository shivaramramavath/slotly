import type { CollectionIndexSpec, Migration } from '../migrations.js';

export const PHASE4_INDEX_SPECS: CollectionIndexSpec[] = [
  {
    collection: 'projects',
    indexes: [{ key: { institutionId: 1, status: 1, createdAt: -1 } }],
  },
  {
    collection: 'project_snapshots',
    indexes: [{ key: { institutionId: 1, projectId: 1, snapshotVersion: -1 }, unique: true }],
  },
  {
    collection: 'project_snapshot_chunks',
    indexes: [{ key: { institutionId: 1, snapshotId: 1, chunkIndex: 1 }, unique: true }],
  },
  {
    collection: 'blueprint_meta',
    indexes: [{ key: { institutionId: 1, projectId: 1 }, unique: true }],
  },
  {
    collection: 'bp_ops',
    indexes: [
      { key: { institutionId: 1, blueprintId: 1, rev: 1 }, unique: true },
      { key: { institutionId: 1, blueprintId: 1, opId: 1 }, unique: true },
    ],
  },
  {
    collection: 'bp_nodes',
    indexes: [{ key: { institutionId: 1, blueprintId: 1, nodeId: 1 }, unique: true }],
  },
  {
    collection: 'bp_canvas_layout',
    indexes: [{ key: { institutionId: 1, blueprintId: 1 }, unique: true }],
  },
  {
    collection: 'validation_runs',
    indexes: [{ key: { institutionId: 1, blueprintId: 1, createdAt: -1 } }],
  },
  {
    collection: 'templates',
    indexes: [{ key: { institutionId: 1, visibility: 1, createdAt: -1 } }],
  },
];

export const phase4ProjectsBlueprintIndexesMigration: Migration = {
  id: '0005_phase4_projects_blueprint_indexes',
  async up(db) {
    for (const spec of PHASE4_INDEX_SPECS) {
      await db.collection(spec.collection).createIndexes(spec.indexes);
    }
  },
};
