import { execSync, spawn } from 'node:child_process';
import { existsSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();

const envPairs = [
  ['apps/api/.env.example', 'apps/api/.env'],
  ['apps/worker/.env.example', 'apps/worker/.env'],
  ['apps/web/.env.example', 'apps/web/.env.local'],
  ['services/solver/.env.example', 'services/solver/.env'],
];

for (const [src, dest] of envPairs) {
  const srcPath = resolve(root, src);
  const destPath = resolve(root, dest);
  if (existsSync(srcPath) && !existsSync(destPath)) {
    copyFileSync(srcPath, destPath);
    console.log(`[bootstrap] Copied ${src} -> ${dest}`);
  }
}

console.log('[bootstrap] Starting Docker infrastructure (mongo, redis, mailpit, minio)...');
try {
  execSync('docker compose up -d --wait', { stdio: 'inherit', cwd: root });
} catch {
  console.warn('[bootstrap] docker compose up --wait failed or Docker is not running; continuing to start apps...');
}

console.log('[bootstrap] Starting apps via turbo dev...');
const child = spawn('pnpm', ['exec', 'turbo', 'dev'], {
  stdio: 'inherit',
  shell: true,
  cwd: root,
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
