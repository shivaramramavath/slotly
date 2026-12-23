import type { MongoClient } from 'mongodb';
import type { IIdGenerator } from '../../../shared/application/interfaces/id-generator.port.js';
import type { IUnitOfWork, TransactionContext } from '../../../shared/application/interfaces/unit-of-work.port.js';
import { UlidGenerator } from '../../../shared/common/utils/id-generator.adapter.js';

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
