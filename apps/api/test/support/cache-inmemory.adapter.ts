import type { CacheEntry, ICache } from '../../src/shared/application/interfaces/cache.port.js';
import type { IClock } from '../../src/shared/application/interfaces/clock.port.js';
import { SystemClock } from '../../src/shared/common/utils/clock.adapter.js';

interface StoredRecord {
  entry: CacheEntry<unknown>;
  expiresAtMs: number;
}

export class InMemoryCache implements ICache {
  private readonly store = new Map<string, StoredRecord>();
  private readonly indexes = new Map<string, { members: Set<string>; expiresAtMs: number | null }>();
  private readonly pointers = new Map<string, { value: string; expiresAtMs: number | null }>();
  private readonly inFlight = new Map<string, Promise<CacheEntry<unknown>>>();

  constructor(private readonly clock: IClock = new SystemClock()) {}

  private isExpired(expiresAtMs: number | null): boolean {
    return expiresAtMs !== null && this.clock.nowMs() >= expiresAtMs;
  }

  private getSync<T>(key: string): CacheEntry<T> | null {
    const rec = this.store.get(key);
    if (!rec) return null;
    if (this.isExpired(rec.expiresAtMs)) {
      this.store.delete(key);
      return null;
    }
    return rec.entry as CacheEntry<T>;
  }

  async get<T>(key: string): Promise<CacheEntry<T> | null> {
    return this.getSync<T>(key);
  }

  async getOrLoad<T>(
    key: string,
    loader: () => Promise<T>,
    ttlSeconds: number,
  ): Promise<CacheEntry<T>> {
    const existing = await this.get<T>(key);
    if (existing && !existing.tombstone) {
      return existing;
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      return pending as Promise<CacheEntry<T>>;
    }

    const promise = (async () => {
      try {
        const value = await loader();
        const entry: CacheEntry<T> = { value, v: 1 };
        this.store.set(key, {
          entry,
          expiresAtMs: this.clock.nowMs() + ttlSeconds * 1000,
        });
        return entry;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }

  async upsert<T>(
    key: string,
    value: T,
    expectedV: number,
    ttlSeconds: number,
  ): Promise<{ ok: true; v: number } | { ok: false; currentV: number | null }> {
    const current = this.getSync<T>(key);
    const currentV = current ? current.v : null;

    if (expectedV === 0) {
      if (current !== null && !current.tombstone) {
        return { ok: false, currentV };
      }
    } else if (current === null || current.v !== expectedV) {
      return { ok: false, currentV };
    }

    const nextV = (current?.v ?? 0) + 1;
    this.store.set(key, {
      entry: { value, v: nextV },
      expiresAtMs: this.clock.nowMs() + ttlSeconds * 1000,
    });
    return { ok: true, v: nextV };
  }

  async patch<T extends Record<string, unknown>>(
    key: string,
    partial: Partial<T>,
    expectedV: number,
    ttlSeconds: number,
  ): Promise<{ ok: true; v: number; value: T } | { ok: false; currentV: number | null }> {
    const current = await this.get<T>(key);
    if (!current || current.tombstone || current.v !== expectedV) {
      return { ok: false, currentV: current?.v ?? null };
    }

    const merged = { ...current.value, ...partial } as T;
    const nextV = current.v + 1;
    this.store.set(key, {
      entry: { value: merged, v: nextV },
      expiresAtMs: this.clock.nowMs() + ttlSeconds * 1000,
    });
    return { ok: true, v: nextV, value: merged };
  }

  async tombstone(key: string, ttlSeconds: number): Promise<void> {
    const current = await this.get<unknown>(key);
    const nextV = (current?.v ?? 0) + 1;
    this.store.set(key, {
      entry: { value: null, v: nextV, tombstone: true },
      expiresAtMs: this.clock.nowMs() + ttlSeconds * 1000,
    });
  }

  async indexAdd(indexKey: string, member: string, ttlSeconds?: number): Promise<void> {
    let idx = this.indexes.get(indexKey);
    if (!idx || this.isExpired(idx.expiresAtMs)) {
      idx = {
        members: new Set<string>(),
        expiresAtMs: ttlSeconds ? this.clock.nowMs() + ttlSeconds * 1000 : null,
      };
      this.indexes.set(indexKey, idx);
    }
    idx.members.add(member);
  }

  async indexRemove(indexKey: string, member: string): Promise<void> {
    const idx = this.indexes.get(indexKey);
    if (idx) {
      idx.members.delete(member);
    }
  }

  async indexMembers(indexKey: string): Promise<string[]> {
    const idx = this.indexes.get(indexKey);
    if (!idx || this.isExpired(idx.expiresAtMs)) {
      this.indexes.delete(indexKey);
      return [];
    }
    return [...idx.members];
  }

  async mget<T>(keys: readonly string[]): Promise<Array<CacheEntry<T> | null>> {
    return Promise.all(keys.map((k) => this.get<T>(k)));
  }

  async swapPointer(
    pointerKey: string,
    targetValue: string,
    ttlSeconds?: number,
  ): Promise<string | null> {
    const prev = await this.getPointer(pointerKey);
    this.pointers.set(pointerKey, {
      value: targetValue,
      expiresAtMs: ttlSeconds ? this.clock.nowMs() + ttlSeconds * 1000 : null,
    });
    return prev;
  }

  async getPointer(pointerKey: string): Promise<string | null> {
    const rec = this.pointers.get(pointerKey);
    if (!rec) return null;
    if (this.isExpired(rec.expiresAtMs)) {
      this.pointers.delete(pointerKey);
      return null;
    }
    return rec.value;
  }
}
