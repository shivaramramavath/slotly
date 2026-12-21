import type { Redis } from 'ioredis';

interface L1Entry {
  v: number;
  permVersion: number;
}

export class L1PermissionCache {
  private readonly store = new Map<string, L1Entry>();

  constructor(private readonly maxEntries = 2000) {}

  get(userId: string): number | null {
    const entry = this.store.get(userId);
    if (!entry) return null;
    // Refresh LRU order
    this.store.delete(userId);
    this.store.set(userId, entry);
    return entry.permVersion;
  }

  upsert(userId: string, permVersion: number, v: number): boolean {
    const current = this.store.get(userId);
    if (current && v <= current.v) {
      return false;
    }
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }
    this.store.set(userId, { v, permVersion });
    return true;
  }

  invalidate(userId: string): void {
    this.store.delete(userId);
  }
}

export async function subscribePermissionSync(
  subscriber: Redis,
  l1: L1PermissionCache,
  onKick?: (userId: string, reason: string) => void,
): Promise<void> {
  await subscriber.subscribe('slotly:perm_sync', 'slotly:kick');
  subscriber.on('message', (channel, raw) => {
    try {
      const msg = JSON.parse(raw) as { userId: string; permVersion?: number; reason?: string };
      if (channel === 'slotly:perm_sync' && msg.permVersion !== undefined) {
        l1.upsert(msg.userId, msg.permVersion, msg.permVersion);
      } else if (channel === 'slotly:kick') {
        l1.invalidate(msg.userId);
        onKick?.(msg.userId, msg.reason ?? 'revoked');
      }
    } catch {
      // Ignore malformed pub/sub messages
    }
  });
}
