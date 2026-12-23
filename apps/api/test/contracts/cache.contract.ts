import { describe, expect, it } from 'vitest';
import type { ICache } from '../../src/shared/application/interfaces/cache.port.js';

export function runCacheContractTests(
  name: string,
  createCache: () => Promise<ICache>,
  cleanup?: () => Promise<void>,
): void {
  describe(`ICache contract (${name})`, () => {
    it('supports getOrLoad with single-flight deduplication', async () => {
      const cache = await createCache();
      let calls = 0;
      const loader = async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 20));
        return { name: 'Aditya Institute' };
      };

      const results = await Promise.all(
        Array.from({ length: 5 }, () => cache.getOrLoad('inst:1', loader, 60)),
      );

      expect(calls).toBe(1);
      for (const r of results) {
        expect(r.value).toEqual({ name: 'Aditya Institute' });
        expect(r.v).toBe(1);
      }
      await cleanup?.();
    });

    it('enforces compare-and-set on upsert including concurrent races', async () => {
      const cache = await createCache();

      const first = await cache.upsert('k:race', { count: 1 }, 0, 60);
      expect(first).toEqual({ ok: true, v: 1 });

      const [r1, r2] = await Promise.all([
        cache.upsert('k:race', { count: 2 }, 1, 60),
        cache.upsert('k:race', { count: 3 }, 1, 60),
      ]);

      const successes = [r1, r2].filter((r) => r.ok);
      const failures = [r1, r2].filter((r) => !r.ok);
      expect(successes).toHaveLength(1);
      expect(failures).toHaveLength(1);
      expect(failures[0]).toEqual({ ok: false, currentV: 2 });

      await cleanup?.();
    });

    it('supports patch, tombstone, mget, indexes, and swapPointer', async () => {
      const cache = await createCache();

      await cache.upsert('doc:1', { a: 1, b: 'x' }, 0, 60);
      const patched = await cache.patch<{ a: number; b: string }>('doc:1', { b: 'y' }, 1, 60);
      expect(patched).toEqual({ ok: true, v: 2, value: { a: 1, b: 'y' } });

      const m = await cache.mget<{ a: number; b: string }>(['doc:1', 'doc:missing']);
      expect(m[0]?.value).toEqual({ a: 1, b: 'y' });
      expect(m[1]).toBeNull();

      await cache.tombstone('doc:1', 60);
      const tomb = await cache.get('doc:1');
      expect(tomb?.tombstone).toBe(true);

      await cache.indexAdd('idx:proj:1', 'sec_a', 60);
      await cache.indexAdd('idx:proj:1', 'sec_b', 60);
      await cache.indexRemove('idx:proj:1', 'sec_a');
      expect(await cache.indexMembers('idx:proj:1')).toEqual(['sec_b']);

      const prev1 = await cache.swapPointer('ptr:published', 'ver_1', 60);
      expect(prev1).toBeNull();
      const prev2 = await cache.swapPointer('ptr:published', 'ver_2', 60);
      expect(prev2).toBe('ver_1');
      expect(await cache.getPointer('ptr:published')).toBe('ver_2');

      await cleanup?.();
    });
  });
}
