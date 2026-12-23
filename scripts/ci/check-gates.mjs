import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function walkFiles(
  dir,
  exts,
  skipDirs = new Set(['node_modules', '.turbo', '.git', '.venv', 'venv', '__pycache__']),
) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts, skipDirs));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

function rel(p) {
  return path.relative(ROOT, p).replace(/\\/g, '/');
}

const failures = [];

// 1. No raw process.env outside config / tests
for (const base of ['apps/api/src', 'apps/worker/src', 'apps/web/src', 'packages']) {
  for (const file of walkFiles(path.join(ROOT, base), ['.ts', '.tsx'])) {
    const r = rel(file);
    if (
      r.includes('/config/') ||
      r.startsWith('packages/config/') ||
      r.endsWith('.test.ts') ||
      r.endsWith('.test.tsx') ||
      r.includes('/test/') ||
      r.includes('/__contracts__/')
    ) {
      continue;
    }
    const content = fs.readFileSync(file, 'utf8');
    if (/\bprocess\.env\b/.test(content)) {
      failures.push(`[raw-env] ${r} references process.env`);
    }
  }
}

// 1b. Standalone Python solver and SOLVER_URL must remain deleted
if (fs.existsSync(path.join(ROOT, 'services/solver'))) {
  failures.push('[solver-removed] services/solver directory must not exist');
}
for (const base of ['apps/api/src', 'apps/worker/src', 'packages/config/src']) {
  for (const file of walkFiles(path.join(ROOT, base), ['.ts'])) {
    const content = fs.readFileSync(file, 'utf8');
    if (/\bSOLVER_URL\b/.test(content)) {
      failures.push(`[solver-removed] ${rel(file)} references SOLVER_URL`);
    }
  }
}

// 2. No mock/demo literals in runtime src
const allowlistPath = path.join(ROOT, 'scripts/ci/no-mock-data-allowlist.txt');
const allowLines = fs.existsSync(allowlistPath)
  ? fs
      .readFileSync(allowlistPath, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
  : [];

const mockPattern = /\b(faker|Aditya|Priya|Karthik|Dr\. Rao|FAC-0|CSE-A|dummy|lorem)\b|\bMath\.random\(/;
for (const base of ['apps/api/src', 'apps/worker/src', 'apps/web/src', 'packages']) {
  for (const file of walkFiles(path.join(ROOT, base), ['.ts', '.tsx'])) {
    const r = rel(file);
    if (
      r.endsWith('.test.ts') ||
      r.endsWith('.test.tsx') ||
      r.includes('/__contracts__/') ||
      r.includes('/test/') ||
      r.includes('/testing/') ||
      r.includes('/fixtures/')
    ) {
      continue;
    }
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (mockPattern.test(line)) {
        const entry = `${r}:${idx + 1}:`;
        if (!allowLines.some((a) => entry.startsWith(a) || line.includes(a))) {
          failures.push(`[mock-data] ${r}:${idx + 1} matches prohibited pattern`);
        }
      }
    });
  }
}

// 3. No Fake/InMemory/Stub/faker/msw in production dist bundles (api & worker)
const fakeBundlePattern = /\b(InMemory[A-Z]\w*|Fake[A-Z]\w*|Stub[A-Z]\w*)\b/;
for (const distDir of ['apps/api/dist', 'apps/worker/dist']) {
  for (const file of walkFiles(path.join(ROOT, distDir), ['.js'])) {
    const r = rel(file);
    if (r.includes('.test.') || r.includes('.contract.')) continue;
    const content = fs.readFileSync(file, 'utf8');
    const m = content.match(fakeBundlePattern);
    if (m) {
      failures.push(`[fake-in-dist] ${r} contains ${m[0]}`);
    }
  }
}

// 4. API modules must not instantiate BullMQ Worker
for (const file of walkFiles(path.join(ROOT, 'apps/api/src/modules'), ['.ts'])) {
  const r = rel(file);
  if (r.endsWith('.test.ts')) continue;
  const content = fs.readFileSync(file, 'utf8');
  if (/\bnew\s+Worker\s*\(/.test(content)) {
    failures.push(`[api-worker] ${r} instantiates BullMQ Worker inside API`);
  }
}

// 5. No corrupted UTF-8 mojibake in source files
const mojibakePattern = new RegExp(
  [
    '\u00c2\u00b7', // Â·
    '\u00e2\u20ac[\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026]', // â€“ â€” â€™ â€œ â€¢ â€¦
    '\u00e2\u2020[\u2019\u2018]', // â†’ â†‘
    '\u00e2\u201a\u00b9', // â‚¹
    '\u00c3\u2014', // Ã—
  ].join('|'),
);
for (const base of ['apps/api/src', 'apps/worker/src', 'apps/web/src', 'packages']) {
  for (const file of walkFiles(path.join(ROOT, base), ['.ts', '.tsx', '.css', '.html'])) {
    const r = rel(file);
    if (r.includes('/node_modules/')) continue;
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (mojibakePattern.test(line)) {
        failures.push(`[mojibake] ${r}:${idx + 1} contains corrupted UTF-8 sequence`);
      }
    });
  }
}

if (failures.length > 0) {
  console.error('CI gates failed:\n' + failures.map((f) => ` - ${f}`).join('\n'));
  process.exit(1);
}

console.log('CI gates passed: raw-env, no-mock-data, no-fakes-in-dist, no-api-workers, mojibake.');
