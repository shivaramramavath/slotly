import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseWorkerConfig } from '@slotly/config';
import { buildQueueRegistry } from './queues/queue.registry.js';

describe('Worker architecture invariants', () => {
  it('every queue in config registry has a DLQ, positive concurrency, and processor wired in worker.ts', () => {
    const cfg = parseWorkerConfig({
      MONGO_URI: 'mongodb://localhost:27017/slotly',
      REDIS_URL: 'redis://localhost:6379',
    });
    const registry = buildQueueRegistry(cfg.queue);
    const workerSrc = fs.readFileSync(path.resolve(import.meta.dirname, 'worker.ts'), 'utf8');

    const names = new Set<string>();
    for (const [key, def] of Object.entries(registry)) {
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.dlqName.length).toBeGreaterThan(0);
      expect(def.concurrency).toBeGreaterThan(0);
      expect(names.has(def.name)).toBe(false);
      names.add(def.name);
      expect(workerSrc).toContain(`registry.${key}!`);
    }
  });
});
