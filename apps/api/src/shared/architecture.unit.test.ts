import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const API_SRC = path.resolve(import.meta.dirname, '..');

function walk(dir: string, suffix: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, suffix));
    else if (entry.name.endsWith(suffix)) out.push(full);
  }
  return out;
}

describe('API architecture invariants', () => {
  it('every controller declares auth/role decorators (@Roles, @Public, or @UseGuards)', () => {
    const controllers = walk(path.join(API_SRC, 'modules'), '.controller.ts');
    expect(controllers.length).toBeGreaterThan(5);
    for (const file of controllers) {
      const content = fs.readFileSync(file, 'utf8');
      const hasAuthz =
        content.includes('@RequireRole(') ||
        content.includes('@Roles(') ||
        content.includes('@Public(') ||
        content.includes('@UseGuards(');
      expect(hasAuthz, `${path.relative(API_SRC, file)} missing authz decorator`).toBe(true);
    }
  });

  it('every Mongo repository enforces tenancy via BaseRepository, PlatformRepository, or institutionId filter', () => {
    const repos = walk(path.join(API_SRC, 'modules'), 'repository.ts');
    expect(repos.length).toBeGreaterThan(0);
    for (const file of repos) {
      const content = fs.readFileSync(file, 'utf8');
      const isTenantSafe =
        content.includes('BaseRepository') ||
        content.includes('PlatformRepository') ||
        content.includes('Platform-scoped') ||
        content.includes('institutionId');
      expect(isTenantSafe, `${path.relative(API_SRC, file)} missing tenant guard`).toBe(true);
    }
  });

  it('no API module instantiates BullMQ Worker directly', () => {
    const files = walk(path.join(API_SRC, 'modules'), '.ts').filter((f) => !f.endsWith('.test.ts'));
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toMatch(/\bnew\s+Worker\s*\(/);
    }
  });

  it('migrations are present and sequentially numbered from 0001', () => {
    const migDir = path.join(API_SRC, 'shared/infrastructure/persistence/migrations');
    const files = fs
      .readdirSync(migDir)
      .filter((f) => /^\d{4}_.+\.ts$/.test(f))
      .sort();
    expect(files.length).toBeGreaterThanOrEqual(10);
    files.forEach((f, idx) => {
      const prefix = String(idx + 1).padStart(4, '0');
      expect(f.startsWith(prefix)).toBe(true);
    });
  });
});
