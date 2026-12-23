import type { Collection, Db, Filter, OptionalUnlessRequiredId } from 'mongodb';
import type { IClock } from '../../../shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../../shared/application/interfaces/id-generator.port.js';
import type {
  BaseEntity,
  ITenantRepository,
  PlatformEntity,
} from '../../../shared/application/interfaces/repository.port.js';
import { SystemClock } from '../../../shared/common/utils/clock.adapter.js';
import { UlidGenerator } from '../../../shared/common/utils/id-generator.adapter.js';

export class TenantRequiredError extends Error {
  constructor(operation: string) {
    super(`institutionId is mandatory for tenant repository operation: ${operation}`);
    this.name = 'TenantRequiredError';
  }
}

export function assertTenantId(institutionId: string, operation: string): void {
  if (!institutionId || typeof institutionId !== 'string' || institutionId.trim() === '') {
    throw new TenantRequiredError(operation);
  }
}

export class BaseRepository<T extends BaseEntity> implements ITenantRepository<T> {
  protected readonly col: Collection<T>;

  constructor(
    db: Db,
    collectionName: string,
    protected readonly idGen: IIdGenerator = new UlidGenerator(),
    protected readonly clock: IClock = new SystemClock(),
  ) {
    this.col = db.collection<T>(collectionName);
  }

  async findById(
    institutionId: string,
    id: string,
    includeDeleted = false,
  ): Promise<T | null> {
    assertTenantId(institutionId, 'findById');
    const filter: Filter<T> = {
      institutionId,
      _id: id,
      ...(includeDeleted ? {} : { deletedAt: null }),
    } as Filter<T>;
    return (await this.col.findOne(filter)) as T | null;
  }

  async findMany(
    institutionId: string,
    filter: Partial<T> = {},
    includeDeleted = false,
  ): Promise<T[]> {
    assertTenantId(institutionId, 'findMany');
    const query: Filter<T> = {
      ...filter,
      institutionId,
      ...(includeDeleted ? {} : { deletedAt: null }),
    } as Filter<T>;
    return (await this.col.find(query).toArray()) as T[];
  }

  async insert(
    institutionId: string,
    doc: Omit<T, '_id' | 'institutionId' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
  ): Promise<T> {
    assertTenantId(institutionId, 'insert');
    const now = this.clock.now();
    const entity = {
      ...doc,
      _id: this.idGen.nextId(),
      institutionId,
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    } as T;
    await this.col.insertOne(entity as OptionalUnlessRequiredId<T>);
    return entity;
  }

  async updateWithVersion(
    institutionId: string,
    id: string,
    expectedV: number,
    patch: Partial<Omit<T, '_id' | 'institutionId' | 'v'>>,
  ): Promise<T | null> {
    assertTenantId(institutionId, 'updateWithVersion');
    const now = this.clock.now();
    const res = await this.col.findOneAndUpdate(
      {
        institutionId,
        _id: id,
        v: expectedV,
        deletedAt: null,
      } as Filter<T>,
      {
        $set: { ...patch, updatedAt: now },
        $inc: { v: 1 },
      } as never,
      { returnDocument: 'after' },
    );
    return res as T | null;
  }

  async softDelete(institutionId: string, id: string, expectedV: number): Promise<boolean> {
    assertTenantId(institutionId, 'softDelete');
    const now = this.clock.now();
    const res = await this.col.updateOne(
      {
        institutionId,
        _id: id,
        v: expectedV,
        deletedAt: null,
      } as Filter<T>,
      {
        $set: { deletedAt: now, updatedAt: now },
        $inc: { v: 1 },
      } as never,
    );
    return res.modifiedCount === 1;
  }
}

export class PlatformRepository<T extends PlatformEntity> {
  protected readonly col: Collection<T>;

  constructor(
    db: Db,
    collectionName: string,
    protected readonly idGen: IIdGenerator = new UlidGenerator(),
    protected readonly clock: IClock = new SystemClock(),
  ) {
    this.col = db.collection<T>(collectionName);
  }

  async findById(id: string, includeDeleted = false): Promise<T | null> {
    const filter: Filter<T> = {
      _id: id,
      ...(includeDeleted ? {} : { deletedAt: null }),
    } as Filter<T>;
    return (await this.col.findOne(filter)) as T | null;
  }

  async insert(
    doc: Omit<T, '_id' | 'v' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
  ): Promise<T> {
    const now = this.clock.now();
    const entity = {
      ...doc,
      _id: this.idGen.nextId(),
      v: 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    } as T;
    await this.col.insertOne(entity as OptionalUnlessRequiredId<T>);
    return entity;
  }
}
