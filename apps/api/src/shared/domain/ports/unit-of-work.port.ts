export interface TransactionContext {
  readonly id: string;
}

export interface IUnitOfWork {
  runInTransaction<T>(fn: (ctx: TransactionContext) => Promise<T>): Promise<T>;
}
