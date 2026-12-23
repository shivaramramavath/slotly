import type { Db } from 'mongodb';
import type { Migration } from '../migrations.js';

export const migration0011Identities: Migration = {
  id: '0011_identities',
  async up(db: Db): Promise<void> {
    const identities = db.collection('identities');
    await identities.createIndex({ provider: 1, subject: 1 }, { unique: true });
    await identities.createIndex({ userId: 1, provider: 1 }, { unique: true });
  },
};
