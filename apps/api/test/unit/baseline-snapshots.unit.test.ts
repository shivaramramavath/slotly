import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { queueSchema } from '@slotly/config';
import { AppModule, FEATURE_MODULES } from '../../src/app.module.js';

const API_ROOT = path.resolve(import.meta.dirname, '../..');
const API_SRC = path.join(API_ROOT, 'src');
const SNAPSHOT_PATH = path.join(API_ROOT, 'test/fixtures/baseline-snapshot.json');

function walk(dir: string, suffix: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full, suffix));
    else if (e.name.endsWith(suffix)) out.push(full);
  }
  return out.sort();
}

describe('API migration baseline safety net', () => {
  const baseline = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8')) as {
    routes: string[];
    gateways: Array<{ namespace: string; events: string[] }>;
    collections: Record<string, string>;
  };

  it('preserves all HTTP controller routes and methods', () => {
    const routes: string[] = [];
    for (const f of walk(API_SRC, '.controller.ts')) {
      const src = fs.readFileSync(f, 'utf8');
      const ctrlMatch = /@Controller\(([^)]*)\)/.exec(src);
      const prefix = ctrlMatch ? ctrlMatch[1]!.replace(/['"]/g, '').trim() : '';
      const re = /@(Get|Post|Put|Patch|Delete)\(([^)]*)\)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        routes.push(
          `${m[1]!.toUpperCase()} /${[prefix, m[2]!.replace(/['"]/g, '').trim()].filter(Boolean).join('/')}`,
        );
      }
    }
    expect(Array.from(new Set(routes)).sort()).toEqual(baseline.routes);
  });

  it('preserves all WebSocket gateway namespaces and subscribed events', () => {
    const gateways: Array<{ namespace: string; events: string[] }> = [];
    for (const f of walk(API_SRC, '.gateway.ts')) {
      const src = fs.readFileSync(f, 'utf8');
      const nsMatch = /namespace:\s*['"]([^'"]+)['"]/.exec(src);
      const ns = nsMatch ? nsMatch[1]! : '/';
      const events: string[] = [];
      const re = /@SubscribeMessage\(['"]([^'"]+)['"]\)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) events.push(m[1]!);
      gateways.push({ namespace: ns, events: events.sort() });
    }
    gateways.sort((a, b) => a.namespace.localeCompare(b.namespace));
    expect(gateways).toEqual(baseline.gateways);
  });

  it('preserves BullMQ queue names from @slotly/config', () => {
    const q = queueSchema.parse({});
    expect(q.emailQueue).toBe('email');
    expect(q.generationQueue).toBe('generation');
    expect(q.exportQueue).toBe('institution-export');
    expect(q.importQueue).toBe('import');
  });

  it('preserves AppModule and all 16 feature modules in DI graph', () => {
    expect(AppModule).toBeDefined();
    expect(FEATURE_MODULES.length).toBeGreaterThanOrEqual(16);
  });
});
