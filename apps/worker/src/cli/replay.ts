import 'dotenv/config';
import { Queue } from 'bullmq';
import { getWorkerConfig } from '../config/index.js';
import { buildQueueRegistry } from '../queues/queue.registry.js';

function parseArgs(argv: string[]): { queue?: string; id?: string } {
  const out: { queue?: string; id?: string } = {};
  for (const arg of argv) {
    if (arg.startsWith('--queue=')) out.queue = arg.slice('--queue='.length);
    if (arg.startsWith('--id=')) out.id = arg.slice('--id='.length);
  }
  return out;
}

export async function replayDeadLetterJob(deps: {
  queueKey: string;
  jobId: string;
}): Promise<{ replayed: boolean; targetQueue: string; jobId: string }> {
  const cfg = getWorkerConfig();
  const registry = buildQueueRegistry(cfg.queue);
  const def =
    registry[deps.queueKey] ?? Object.values(registry).find((d) => d.name === deps.queueKey);
  if (!def) {
    throw new Error(`Unknown queue: ${deps.queueKey}`);
  }

  const redisUrl = new URL(cfg.redis.url);
  const connection = { host: redisUrl.hostname, port: Number(redisUrl.port || 6379) };
  const dlq = new Queue(def.dlqName, { connection });
  const target = new Queue(def.name, { connection });

  try {
    const dlqJob = await dlq.getJob(deps.jobId);
    if (!dlqJob) {
      throw new Error(`DLQ job ${deps.jobId} not found in ${def.dlqName}`);
    }
    const payload = dlqJob.data as { name?: string; data?: Record<string, unknown> };
    await target.add(payload.name ?? dlqJob.name, payload.data ?? {}, def.defaultJobOptions);
    await dlqJob.remove();
    return { replayed: true, targetQueue: def.name, jobId: deps.jobId };
  } finally {
    await dlq.close();
    await target.close();
  }
}

if (process.argv[1]?.includes('replay')) {
  const { queue, id } = parseArgs(process.argv.slice(2));
  if (!queue || !id) {
    console.error('Usage: pnpm worker:replay --queue=<name> --id=<jobId>');
    process.exit(1);
  }
  replayDeadLetterJob({ queueKey: queue, jobId: id })
    .then((res) => {
      console.log(JSON.stringify(res));
      process.exit(0);
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
