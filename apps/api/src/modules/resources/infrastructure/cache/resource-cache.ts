import type { ResourceKind } from '@slotly/contracts';
import { ttlWithJitter, type ICache } from '../../../../shared/application/interfaces/cache.port.js';
import type { IOutbox } from '../../../../shared/application/interfaces/outbox.port.js';
import type { AnyResource } from '../../domain/entities.js';

const KIND_PREFIX: Record<ResourceKind, string> = {
  faculty: 'fac',
  subject: 'sub',
  room: 'room',
};

export class ResourceCacheP0 {
  constructor(
    private readonly cache: ICache,
    private readonly outbox: IOutbox,
  ) {}

  entityKey(institutionId: string, kind: ResourceKind, id: string): string {
    return `inst:${institutionId}:${KIND_PREFIX[kind]}:${id}`;
  }

  indexKey(institutionId: string, kind: ResourceKind): string {
    return `inst:${institutionId}:${KIND_PREFIX[kind]}:idx`;
  }

  async getById<T extends AnyResource>(
    institutionId: string,
    kind: ResourceKind,
    id: string,
    loader: () => Promise<T | null>,
  ): Promise<T | null> {
    const key = this.entityKey(institutionId, kind, id);
    const cached = await this.cache.get<T>(key);
    if (cached) {
      if (cached.tombstone) return null;
      return cached.value;
    }

    const loaded = await loader();
    if (!loaded) return null;
    await this.cache
      .upsert(key, loaded, 0, ttlWithJitter(300))
      .catch(() => undefined);
    return loaded;
  }

  async syncAfterWrite<T extends AnyResource>(
    institutionId: string,
    kind: ResourceKind,
    entity: T,
    expectedPrevV: number,
  ): Promise<void> {
    const key = this.entityKey(institutionId, kind, entity._id);
    const ttl = ttlWithJitter(300);

    try {
      const res = await this.cache.upsert(key, entity, expectedPrevV, ttl);
      if (!res.ok) {
        await this.outbox.enqueue(
          'cache.repair',
          { kind, entityId: entity._id, expectedV: entity.v },
          institutionId,
        );
      } else {
        await this.cache.indexAdd(this.indexKey(institutionId, kind), entity._id, ttl);
      }
    } catch {
      // Mongo commit already succeeded; schedule repair via outbox
      await this.outbox
        .enqueue('cache.repair', { kind, entityId: entity._id, expectedV: entity.v }, institutionId)
        .catch(() => undefined);
    }
  }

  async tombstone(institutionId: string, kind: ResourceKind, id: string): Promise<void> {
    const key = this.entityKey(institutionId, kind, id);
    await this.cache.tombstone(key, ttlWithJitter(120)).catch(() => undefined);
    await this.cache.indexRemove(this.indexKey(institutionId, kind), id).catch(() => undefined);
  }
}
