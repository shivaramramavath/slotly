import { describe, expect, it } from 'vitest';
import { ConfigValidationError, parseWorkerConfig } from '@slotly/config';
import { buildQueueRegistry } from './queues/queue.registry.js';
import { getScheduleCatalog } from './schedulers/schedule.catalog.js';

describe('worker boot & config', () => {
  it('validates worker env using shared schemas and builds queue/schedule registries', () => {
    const cfg = parseWorkerConfig({
      MONGO_URI: 'mongodb://localhost:27017/slotly',
      REDIS_URL: 'redis://localhost:6379',
    });
    expect(cfg.queue.outboxPollIntervalMs).toBe(2000);
    expect(cfg.queue.generationQueue).toBe('generation');

    const registry = buildQueueRegistry(cfg.queue);
    expect(Object.keys(registry)).toEqual(
      expect.arrayContaining([
        'email',
        'generation',
        'import',
        'export',
        'outbox',
        'publish',
        'cache',
        'analytics',
        'notifications',
        'maintenance',
        'reconcile',
        'cron',
      ]),
    );

    const schedules = getScheduleCatalog(cfg.queue);
    expect(schedules.map((s) => s.id)).toEqual([
      'minute-reconcile',
      'hourly-invitations',
      'nightly-stuck-emails',
      'daily-suspension-check',
    ]);
  });

  it('aborts boot with ConfigValidationError when required env is missing', () => {
    expect(() => parseWorkerConfig({})).toThrow(ConfigValidationError);
  });
});
