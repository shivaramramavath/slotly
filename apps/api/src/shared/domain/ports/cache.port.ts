export interface CacheEntry<T> {
  value: T;
  v: number;
  tombstone?: boolean;
}

export interface ICache {
  get<T>(key: string): Promise<CacheEntry<T> | null>;

  getOrLoad<T>(
    key: string,
    loader: () => Promise<T>,
    ttlSeconds: number,
  ): Promise<CacheEntry<T>>;

  /**
   * Compare-and-set upsert on version `v`.
   * If `expectedV` is provided, succeeds only if current version equals `expectedV`
   * (or key does not exist when `expectedV === 0`).
   * Returns `{ ok: true, v: nextV }` or `{ ok: false, currentV }`.
   */
  upsert<T>(
    key: string,
    value: T,
    expectedV: number,
    ttlSeconds: number,
  ): Promise<{ ok: true; v: number } | { ok: false; currentV: number | null }>;

  patch<T extends Record<string, unknown>>(
    key: string,
    partial: Partial<T>,
    expectedV: number,
    ttlSeconds: number,
  ): Promise<{ ok: true; v: number; value: T } | { ok: false; currentV: number | null }>;

  tombstone(key: string, ttlSeconds: number): Promise<void>;

  indexAdd(indexKey: string, member: string, ttlSeconds?: number): Promise<void>;

  indexRemove(indexKey: string, member: string): Promise<void>;

  indexMembers(indexKey: string): Promise<string[]>;

  mget<T>(keys: readonly string[]): Promise<Array<CacheEntry<T> | null>>;

  swapPointer(pointerKey: string, targetValue: string, ttlSeconds?: number): Promise<string | null>;

  getPointer(pointerKey: string): Promise<string | null>;
}

/**
 * Adds +/- jitterRatio (default 15%) to base TTL seconds to prevent cache stampedes.
 */
export function ttlWithJitter(baseSeconds: number, jitterRatio = 0.15): number {
  const delta = baseSeconds * jitterRatio;
  const min = Math.max(1, Math.floor(baseSeconds - delta));
  const max = Math.ceil(baseSeconds + delta);
  return Math.floor(min + Math.random() * (max - min + 1));
}
