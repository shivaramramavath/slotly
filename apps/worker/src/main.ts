import 'dotenv/config';
import { getWorkerConfig } from './config/index.js';
import { startWorker } from './worker.js';

async function main() {
  const cfg = getWorkerConfig();
  await startWorker(cfg);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
