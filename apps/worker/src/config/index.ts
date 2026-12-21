import { parseWorkerConfig, type WorkerConfig } from '@slotly/config';

let cachedConfig: WorkerConfig | null = null;

export function getWorkerConfig(): WorkerConfig {
  if (!cachedConfig) {
    cachedConfig = parseWorkerConfig();
  }
  return cachedConfig;
}
