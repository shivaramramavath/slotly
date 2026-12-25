import fs from 'node:fs';
import path from 'node:path';

const strict = process.argv.includes('--strict');
const appDir = path.resolve('apps/web/src/app');
const issues = [];

function walkDirs(dir) {
  const out = [dir];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...walkDirs(path.join(dir, e.name)));
  }
  return out;
}

for (const dir of walkDirs(appDir)) {
  const rel = path.relative(appDir, dir).replace(/\\/g, '/') || '/';
  const isSlot = path.basename(dir).startsWith('@');
  const isGroup = path.basename(dir).startsWith('(') && path.basename(dir).endsWith(')');
  const hasPage = fs.existsSync(path.join(dir, 'page.tsx'));

  if (isSlot) {
    for (const req of ['default.tsx', 'loading.tsx', 'error.tsx']) {
      if (!fs.existsSync(path.join(dir, req))) {
        issues.push(`Slot ${rel} missing ${req}`);
      }
    }
  }

  if (isGroup && !rel.includes('(' + ')')) {
    for (const req of ['layout.tsx', 'loading.tsx', 'error.tsx']) {
      if (!fs.existsSync(path.join(dir, req))) {
        issues.push(`Group ${rel} missing ${req}`);
      }
    }
  }

  if (hasPage) {
    const lines = fs.readFileSync(path.join(dir, 'page.tsx'), 'utf8').split('\n').length;
    if (lines > 60) {
      issues.push(`Page ${rel}/page.tsx has ${lines} lines (> 60)`);
    }
  }
}

console.log(`[web-conventions] ${issues.length} issue(s) found.`);
for (const issue of issues) console.log(` - ${issue}`);
if (strict && issues.length > 0) process.exit(1);
