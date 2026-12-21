import type { CollectionIndexSpec, Migration } from '../migrations.js';

export const PHASE1_INDEX_SPECS: CollectionIndexSpec[] = [
  {
    collection: 'users',
    indexes: [
      { key: { email: 1 }, unique: true },
      { key: { googleId: 1 }, sparse: true },
      { key: { emailVerificationTokenHash: 1 }, sparse: true },
      { key: { passwordResetTokenHash: 1 }, sparse: true },
    ],
  },
  {
    collection: 'institutions',
    indexes: [{ key: { ownerUserId: 1 } }, { key: { status: 1 } }],
  },
  {
    collection: 'memberships',
    indexes: [
      { key: { institutionId: 1, userId: 1 }, unique: true },
      { key: { userId: 1, status: 1 } },
    ],
  },
  {
    collection: 'invitations',
    indexes: [
      { key: { institutionId: 1, email: 1 } },
      { key: { tokenHash: 1 }, unique: true },
      { key: { status: 1, expiresAt: 1 } },
    ],
  },
  {
    collection: 'sessions',
    indexes: [
      { key: { userId: 1, revokedAt: 1 } },
      { key: { refreshTokenHash: 1 }, unique: true },
      { key: { familyId: 1 } },
      { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    ],
  },
  {
    collection: 'email_log',
    indexes: [
      { key: { institutionId: 1, createdAt: -1 } },
      { key: { status: 1, createdAt: 1 } },
    ],
  },
  {
    collection: 'suppression_list',
    indexes: [{ key: { email: 1 }, unique: true }],
  },
];

export const phase1AuthIndexesMigration: Migration = {
  id: '0002_phase1_auth_indexes',
  async up(db) {
    for (const spec of PHASE1_INDEX_SPECS) {
      await db.collection(spec.collection).createIndexes(spec.indexes);
    }
  },
};
