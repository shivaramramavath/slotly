import type { MongoClient } from 'mongodb';
import type { IIdGenerator } from '../../domain/ports/id-generator.port.js';
import type { IUnitOfWork, TransactionContext } from '../../domain/ports/unit-of-work.port.js';
import { UlidGenerator } from './id-generator.adapter.js';

export class MongoUnitOfWork implements IUnitOfWork {
  constructor(
    private readonly client: MongoClient,
    private readonly idGen: IIdGenerator = new UlidGenerator(),
  ) {}

  async runInTransaction<T>(fn: (ctx: TransactionContext) => Promise<T>): Promise<T> {
    const session = this.client.startSession();
    try {
      let result!: T;
      await session.withTransaction(async () => {
        result = await fn({ id: this.idGen.nextId() });
      });
      return result;
    } finally {
      await session.endSession();
    }
  }
}
