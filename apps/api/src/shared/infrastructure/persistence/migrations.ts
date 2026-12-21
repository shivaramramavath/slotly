import type { Db, IndexDescription } from 'mongodb';

export interface CollectionIndexSpec {
  collection: string;
  indexes: IndexDescription[];
}

export interface Migration {
  id: string;
  up(db: Db): Promise<void>;
}

export class IndexBootstrapRunner {
  async ensureIndexes(db: Db, specs: readonly CollectionIndexSpec[]): Promise<void> {
    for (const spec of specs) {
      await db.collection(spec.collection).createIndexes(spec.indexes);
    }
  }
}

export class MigrationRunner {
  async run(db: Db, migrations: readonly Migration[]): Promise<string[]> {
    const appliedCol = db.collection<{ _id: string; appliedAt: Date }>('_migrations');
    const applied = new Set((await appliedCol.find().toArray()).map((m) => m._id));
    const newlyApplied: string[] = [];

    for (const m of migrations) {
      if (applied.has(m.id)) continue;
      await m.up(db);
      await appliedCol.insertOne({ _id: m.id, appliedAt: new Date() });
      newlyApplied.push(m.id);
    }
    return newlyApplied;
  }
}
