import { describe, expect, it, vi } from 'vitest';
import { createEmptyBlueprintState } from '@slotly/ops';
import { InMemoryCache } from '../../../../test/support/cache-inmemory.adapter.js';
import { BlueprintCacheService } from '../../../../src/modules/blueprint/infrastructure/cache/blueprint-cache.service.js';

describe('BlueprintCacheService', () => {
  it('deduplicates concurrent graph computations with single-flight and records CAS rejections', async () => {
    const cache = new InMemoryCache();
    const state = createEmptyBlueprintState();
    const repo = {
      getMeta: vi.fn().mockResolvedValue({ rev: 1, projectId: 'p1' }),
      getState: vi.fn().mockResolvedValue(state),
      listOpsSince: vi.fn().mockResolvedValue([]),
    } as never;

    const svc = new BlueprintCacheService(cache, repo);
    let computeCount = 0;
    const compute = async () => {
      computeCount += 1;
      await new Promise((r) => setTimeout(r, 20));
      return { rev: 1, nodes: [] };
    };

    const [a, b] = await Promise.all([
      svc.getOrComputeGraph('inst_1', 'bp_1', 1, compute),
      svc.getOrComputeGraph('inst_1', 'bp_1', 1, compute),
    ]);
    expect(computeCount).toBe(1);
    expect(svc.metrics.singleFlightSaved).toBe(1);
    expect(a.rev).toBe(1);
    expect(b.rev).toBe(1);

    // Out-of-order CAS update is rejected and tombstones stale entry
    await svc.updateHotCopy('inst_1', 'bp_1', 0, { ...state, rev: 1 }, ['sec_1']);
    await svc.updateHotCopy('inst_1', 'bp_1', 0, { ...state, rev: 2 }, ['sec_1']);
    expect(svc.metrics.casRejections).toBe(1);
  });

  it('negative-caches missing blueprints briefly', async () => {
    const cache = new InMemoryCache();
    const getMeta = vi.fn().mockResolvedValue(null);
    const repo = { getMeta, getState: vi.fn().mockResolvedValue(null) } as never;
    const svc = new BlueprintCacheService(cache, repo);

    expect(await svc.getOrRebuildHotState('inst_1', 'bp_missing')).toBeNull();
    expect(await svc.getOrRebuildHotState('inst_1', 'bp_missing')).toBeNull();
    expect(getMeta).toHaveBeenCalledTimes(1);
    expect(svc.metrics.negativeHits).toBe(1);
  });
});
