import type { IClock } from '../../src/shared/application/interfaces/clock.port.js';
import type { IIdGenerator } from '../../src/shared/application/interfaces/id-generator.port.js';
import { SystemClock } from '../../src/shared/common/utils/clock.adapter.js';
import { UlidGenerator } from '../../src/shared/common/utils/id-generator.adapter.js';
import type {
  BaseEntity,
  ITenantRepository,
} from '../../src/shared/application/interfaces/repository.port.js';
import { assertTenantId } from '../../src/infrastructure/database/mongodb/base.repository.js';

export class InMemoryTenantRepository<T extends BaseEntity> implements ITenantRepository<T> {
  private readonly store = new Map<string, T>();

  constructor(
    private readonly idGen: IIdGenerator = new UlidGenerator(),
    private readonly clock: IClock = new SystemClock(),
  ) {}

  async findById(
    institutionId: string,
    id: string,
    includeDeleted = false,
  ): Promise<T | null> {
    assertTenantId(institutionId, 'findById');
    const doc = this.store.get(id);
    if (!doc || doc.institutionId !== institutionId) return null;
    if (!includeDeleted && doc.deletedAt !== null) return null;
    return { ...doc };
  }

  async findMany(
    institutionId: string,
    filter: Partial<T> = {},
    includeDeleted = false,
  ): Promise<T[]> {
    assertTenantId(institutionId, 'findMany');
    const results: T[] = [];
    for (const doc of this.store.values()) {
      if (doc.institutionId !== institutionId) continue;
      if (!includeDeleted && doc.deletedAt !== null) continue;
      let matches = true;
      for (const [k, v] of Object.entries(filter)) {
        if (v !== undefined && (doc as Record<string, unknown>)[k] !== v) {
          matches = false;
          break;
        }
      }
      if (matches) results.push({ ...doc });
    }
    return results;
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
    this.store.set(entity._id, entity);
    return { ...entity };
  }

  async updateWithVersion(
    institutionId: string,
    id: string,
    expectedV: number,
    patch: Partial<Omit<T, '_id' | 'institutionId' | 'v'>>,
  ): Promise<T | null> {
    assertTenantId(institutionId, 'updateWithVersion');
    const existing = this.store.get(id);
    if (
      !existing ||
      existing.institutionId !== institutionId ||
      existing.v !== expectedV ||
      existing.deletedAt !== null
    ) {
      return null;
    }
    const updated: T = {
      ...existing,
      ...patch,
      v: existing.v + 1,
      updatedAt: this.clock.now(),
    };
    this.store.set(id, updated);
    return { ...updated };
  }

  async softDelete(institutionId: string, id: string, expectedV: number): Promise<boolean> {
    assertTenantId(institutionId, 'softDelete');
    const existing = this.store.get(id);
    if (
      !existing ||
      existing.institutionId !== institutionId ||
      existing.v !== expectedV ||
      existing.deletedAt !== null
    ) {
      return false;
    }
    const now = this.clock.now();
    this.store.set(id, {
      ...existing,
      deletedAt: now,
      updatedAt: now,
      v: existing.v + 1,
    });
    return true;
  }
}
