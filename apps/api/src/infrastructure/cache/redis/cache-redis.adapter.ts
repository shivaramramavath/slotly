import type { Redis } from 'ioredis';
import type { CacheEntry, ICache } from '../../../shared/application/interfaces/cache.port.js';

const UPSERT_LUA = `
local raw = redis.call('GET', KEYS[1])
local expectedV = tonumber(ARGV[1])
local newValueJson = ARGV[2]
local ttl = tonumber(ARGV[3])

if not raw then
  if expectedV ~= 0 then
    return {0, -1}
  end
  local nextEntry = cjson.encode({ value = cjson.decode(newValueJson), v = 1 })
  redis.call('SET', KEYS[1], nextEntry, 'EX', ttl)
  return {1, 1}
end

local current = cjson.decode(raw)
local currentV = tonumber(current.v) or 0
if expectedV == 0 then
  if not current.tombstone then
    return {0, currentV}
  end
elseif currentV ~= expectedV then
  return {0, currentV}
end

local nextV = currentV + 1
local nextEntry = cjson.encode({ value = cjson.decode(newValueJson), v = nextV })
redis.call('SET', KEYS[1], nextEntry, 'EX', ttl)
return {1, nextV}
`;

export class RedisCache implements ICache {
  private readonly inFlight = new Map<string, Promise<CacheEntry<unknown>>>();

  constructor(private readonly redis: Redis) {}

  async get<T>(key: string): Promise<CacheEntry<T> | null> {
    const raw = await this.redis.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as CacheEntry<T>;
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
        await this.redis.set(key, JSON.stringify(entry), 'EX', ttlSeconds);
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
    const res = (await this.redis.eval(
      UPSERT_LUA,
      1,
      key,
      String(expectedV),
      JSON.stringify(value),
      String(ttlSeconds),
    )) as [number, number];

    if (res[0] === 1) {
      return { ok: true, v: res[1] };
    }
    return { ok: false, currentV: res[1] === -1 ? null : res[1] };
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
    const result = await this.upsert(key, merged, expectedV, ttlSeconds);
    if (!result.ok) {
      return result;
    }
    return { ok: true, v: result.v, value: merged };
  }

  async tombstone(key: string, ttlSeconds: number): Promise<void> {
    const current = await this.get<unknown>(key);
    const nextV = (current?.v ?? 0) + 1;
    const entry: CacheEntry<null> = { value: null, v: nextV, tombstone: true };
    await this.redis.set(key, JSON.stringify(entry), 'EX', ttlSeconds);
  }

  async indexAdd(indexKey: string, member: string, ttlSeconds?: number): Promise<void> {
    await this.redis.sadd(indexKey, member);
    if (ttlSeconds) {
      await this.redis.expire(indexKey, ttlSeconds);
    }
  }

  async indexRemove(indexKey: string, member: string): Promise<void> {
    await this.redis.srem(indexKey, member);
  }

  async indexMembers(indexKey: string): Promise<string[]> {
    return this.redis.smembers(indexKey);
  }

  async mget<T>(keys: readonly string[]): Promise<Array<CacheEntry<T> | null>> {
    if (keys.length === 0) return [];
    const values = await this.redis.mget(...keys);
    return values.map((v) => (v ? (JSON.parse(v) as CacheEntry<T>) : null));
  }

  async swapPointer(
    pointerKey: string,
    targetValue: string,
    ttlSeconds?: number,
  ): Promise<string | null> {
    const prev = await this.redis.getset(pointerKey, targetValue);
    if (ttlSeconds) {
      await this.redis.expire(pointerKey, ttlSeconds);
    }
    return prev;
  }

  async getPointer(pointerKey: string): Promise<string | null> {
    return this.redis.get(pointerKey);
  }
}
