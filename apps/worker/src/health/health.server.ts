import http, { type Server } from 'node:http';
import type { Redis } from 'ioredis';
import type { MongoClient } from 'mongodb';
import type { Logger } from 'pino';

export class WorkerMetricsRegistry {
  private readonly processed = new Map<string, number>();
  private readonly failed = new Map<string, number>();
  private readonly dlq = new Map<string, number>();
  private readonly active = new Map<string, number>();

  incProcessed(queue: string): void {
    this.processed.set(queue, (this.processed.get(queue) ?? 0) + 1);
  }

  incFailed(queue: string): void {
    this.failed.set(queue, (this.failed.get(queue) ?? 0) + 1);
  }

  incDlq(queue: string): void {
    this.dlq.set(queue, (this.dlq.get(queue) ?? 0) + 1);
  }

  incActive(queue: string, delta: 1 | -1): void {
    this.active.set(queue, Math.max(0, (this.active.get(queue) ?? 0) + delta));
  }

  renderPrometheus(): string {
    const lines: string[] = [
      '# HELP slotly_worker_jobs_processed_total Total completed jobs per queue',
      '# TYPE slotly_worker_jobs_processed_total counter',
    ];
    for (const [q, v] of this.processed) {
      lines.push(`slotly_worker_jobs_processed_total{queue="${q}"} ${v}`);
    }
    lines.push('# HELP slotly_worker_jobs_failed_total Total failed jobs per queue');
    lines.push('# TYPE slotly_worker_jobs_failed_total counter');
    for (const [q, v] of this.failed) {
      lines.push(`slotly_worker_jobs_failed_total{queue="${q}"} ${v}`);
    }
    lines.push('# HELP slotly_worker_jobs_dlq_total Total jobs routed to DLQ per queue');
    lines.push('# TYPE slotly_worker_jobs_dlq_total counter');
    for (const [q, v] of this.dlq) {
      lines.push(`slotly_worker_jobs_dlq_total{queue="${q}"} ${v}`);
    }
    lines.push('# HELP slotly_worker_jobs_active Current active jobs per queue');
    lines.push('# TYPE slotly_worker_jobs_active gauge');
    for (const [q, v] of this.active) {
      lines.push(`slotly_worker_jobs_active{queue="${q}"} ${v}`);
    }
    return `${lines.join('\n')}\n`;
  }
}

export function startHealthServer(deps: {
  port: number;
  mongoClient: MongoClient;
  redis: Redis;
  metrics: WorkerMetricsRegistry;
  logger: Logger;
}): Server {
  const server = http.createServer(async (req, res) => {
    if (req.url === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.url === '/readyz') {
      try {
        await deps.mongoClient.db().command({ ping: 1 });
        await deps.redis.ping();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, mongo: 'up', redis: 'up' }));
      } catch (err) {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: false,
            error: err instanceof Error ? err.message : 'unready',
          }),
        );
      }
      return;
    }

    if (req.url === '/metrics') {
      res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4' });
      res.end(deps.metrics.renderPrometheus());
      return;
    }

    res.writeHead(404);
    res.end();
  });

  server.listen(deps.port, () => {
    deps.logger.info({ port: deps.port }, 'Worker health & metrics server listening');
  });

  return server;
}
