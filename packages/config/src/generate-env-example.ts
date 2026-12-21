import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderEnvExample } from './index.js';

const target = resolve(process.cwd(), '.env.example');
writeFileSync(target, renderEnvExample(), 'utf8');
console.log(`Wrote ${target}`);
