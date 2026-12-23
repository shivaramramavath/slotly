import type { IIdGenerator } from '../../src/shared/application/interfaces/id-generator.port.js';
import type { IUnitOfWork, TransactionContext } from '../../src/shared/application/interfaces/unit-of-work.port.js';
import { UlidGenerator } from '../../src/shared/common/utils/id-generator.adapter.js';

export class FakeUnitOfWork implements IUnitOfWork {
  constructor(private readonly idGen: IIdGenerator = new UlidGenerator()) {}

  async runInTransaction<T>(fn: (ctx: TransactionContext) => Promise<T>): Promise<T> {
    return fn({ id: this.idGen.nextId() });
  }
}
