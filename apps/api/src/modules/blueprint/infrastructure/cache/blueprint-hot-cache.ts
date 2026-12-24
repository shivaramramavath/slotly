import { applyBlueprintOps, type BlueprintDocumentState } from '@slotly/ops';
import { ttlWithJitter, type ICache } from '../../../../shared/application/interfaces/cache.port.js';
import type { IBlueprintRepository } from '../../application/interfaces/blueprint.ports.js';

export interface HotCacheMetrics {
  hits: number;
  misses: number;
  casRejections: number;
}

export class BlueprintHotCache {
  public readonly metrics: HotCacheMetrics = { hits: 0, misses: 0, casRejections: 0 };

  constructor(
    private readonly cache: ICache,
    private readonly repo: IBlueprintRepository,
  ) {}

  private key(institutionId: string, blueprintId: string): string {
    return `inst:${institutionId}:bp:hot:${blueprintId}`;
  }

  async getOrRebuild(
    institutionId: string,
    blueprintId: string,
  ): Promise<BlueprintDocumentState | null> {
    const k = this.key(institutionId, blueprintId);
    const cached = await this.cache.get<BlueprintDocumentState>(k);
    if (cached && !cached.tombstone) {
      this.metrics.hits += 1;
      return cached.value;
    }

    this.metrics.misses += 1;
    const meta = await this.repo.getMeta(institutionId, blueprintId);
    const baseState = await this.repo.getState(institutionId, blueprintId);
    if (!meta || !baseState) return null;

    let rebuilt = baseState;
    if (rebuilt.rev < meta.rev) {
      const tail = await this.repo.listOpsSince(institutionId, blueprintId, rebuilt.rev);
      if (tail.length > 0) {
        rebuilt = applyBlueprintOps(
          rebuilt,
          tail.map((t) => t.op),
        ).state;
      }
    }

    await this.cache.upsert(k, rebuilt, 0, ttlWithJitter(600)).catch(() => undefined);
    return rebuilt;
  }

  async updateHotCopy(
    institutionId: string,
    blueprintId: string,
    expectedRev: number,
    nextState: BlueprintDocumentState,
  ): Promise<void> {
    const k = this.key(institutionId, blueprintId);
    const res = await this.cache.upsert(k, nextState, expectedRev, ttlWithJitter(600));
    if (!res.ok) {
      this.metrics.casRejections += 1;
      // Rebuild on next read
      await this.cache.tombstone(k, 30).catch(() => undefined);
    }
  }
}
