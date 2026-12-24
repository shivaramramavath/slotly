import { Inject, Injectable } from '@nestjs/common';
import { applyBlueprintOps, type BlueprintDocumentState } from '@slotly/ops';
import { ttlWithJitter, type ICache } from '../../../../shared/application/interfaces/cache.port.js';
import { CORE_TOKENS } from '../../../../shared/application/interfaces/tokens.js';
import { BLUEPRINT_TOKENS, type IBlueprintCache, type IBlueprintRepository } from '../../application/interfaces/blueprint.ports.js';

export interface BlueprintCacheMetrics {
  hits: number;
  misses: number;
  casRejections: number;
  singleFlightSaved: number;
  recomputes: number;
  negativeHits: number;
}

@Injectable()
export class BlueprintCacheService implements IBlueprintCache {
  public readonly metrics: BlueprintCacheMetrics = {
    hits: 0,
    misses: 0,
    casRejections: 0,
    singleFlightSaved: 0,
    recomputes: 0,
    negativeHits: 0,
  };

  private readonly inFlight = new Map<string, Promise<unknown>>();

  constructor(
    @Inject(CORE_TOKENS.CACHE) private readonly cache: ICache,
    @Inject(BLUEPRINT_TOKENS.BLUEPRINT_REPO) private readonly repo: IBlueprintRepository,
  ) {}

  private hotKey(institutionId: string, blueprintId: string): string {
    return `inst:${institutionId}:bp:v1:hot:${blueprintId}`;
  }

  private graphKey(institutionId: string, blueprintId: string): string {
    return `inst:${institutionId}:bp:v1:graph:${blueprintId}`;
  }

  private nodeKey(institutionId: string, blueprintId: string, nodeId: string): string {
    return `inst:${institutionId}:bp:v1:node:${blueprintId}:${nodeId}`;
  }

  private missingKey(institutionId: string, blueprintId: string): string {
    return `inst:${institutionId}:bp:v1:missing:${blueprintId}`;
  }

  async singleFlight<T>(flightKey: string, compute: () => Promise<T>): Promise<T> {
    const existing = this.inFlight.get(flightKey) as Promise<T> | undefined;
    if (existing) {
      this.metrics.singleFlightSaved += 1;
      return existing;
    }
    const promise = compute().finally(() => {
      this.inFlight.delete(flightKey);
    });
    this.inFlight.set(flightKey, promise);
    return promise;
  }

  async getOrRebuildHotState(
    institutionId: string,
    blueprintId: string,
  ): Promise<BlueprintDocumentState | null> {
    const neg = await this.cache.get<boolean>(this.missingKey(institutionId, blueprintId));
    if (neg && !neg.tombstone && neg.value === true) {
      this.metrics.negativeHits += 1;
      return null;
    }

    const k = this.hotKey(institutionId, blueprintId);
    const cached = await this.cache.get<BlueprintDocumentState>(k);
    if (cached && !cached.tombstone) {
      this.metrics.hits += 1;
      return cached.value;
    }

    return this.singleFlight(`hot:${institutionId}:${blueprintId}`, async () => {
      this.metrics.misses += 1;
      const meta = await this.repo.getMeta(institutionId, blueprintId);
      const baseState = await this.repo.getState(institutionId, blueprintId);
      if (!meta || !baseState) {
        await this.cache.upsert(this.missingKey(institutionId, blueprintId), true, 0, 30).catch(() => undefined);
        return null;
      }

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
    });
  }

  async updateHotCopy(
    institutionId: string,
    blueprintId: string,
    expectedRev: number,
    nextState: BlueprintDocumentState,
    changedNodeIds: readonly string[] = [],
  ): Promise<void> {
    const k = this.hotKey(institutionId, blueprintId);
    const res = await this.cache.upsert(k, nextState, expectedRev, ttlWithJitter(600));
    if (!res.ok) {
      this.metrics.casRejections += 1;
      await this.cache.tombstone(k, 30).catch(() => undefined);
    }
    for (const nodeId of changedNodeIds) {
      await this.cache
        .tombstone(this.nodeKey(institutionId, blueprintId, nodeId), 30)
        .catch(() => undefined);
    }
    await this.cache.tombstone(this.graphKey(institutionId, blueprintId), 30).catch(() => undefined);
  }

  async getOrComputeGraph<T extends { rev: number }>(
    institutionId: string,
    blueprintId: string,
    expectedRev: number,
    compute: () => Promise<T>,
  ): Promise<T> {
    const gk = this.graphKey(institutionId, blueprintId);
    const cached = await this.cache.get<T>(gk);
    if (cached && !cached.tombstone && cached.value.rev === expectedRev) {
      this.metrics.hits += 1;
      return cached.value;
    }

    return this.singleFlight(`graph:${institutionId}:${blueprintId}:${expectedRev}`, async () => {
      this.metrics.misses += 1;
      this.metrics.recomputes += 1;
      const fresh = await compute();
      await this.cache.upsert(gk, fresh, 0, ttlWithJitter(300)).catch(() => undefined);
      return fresh;
    });
  }
}
