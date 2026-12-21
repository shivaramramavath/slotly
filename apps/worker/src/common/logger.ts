import pino, { type Logger } from 'pino';

export interface JobLogContext {
  jobId?: string;
  queue?: string;
  institutionId?: string;
  requestId?: string;
}

export function createWorkerLogger(level: string): Logger {
  return pino({
    level,
    base: { service: 'slotly-worker' },
  });
}

export function childJobLogger(logger: Logger, ctx: JobLogContext): Logger {
  return logger.child({
    ...(ctx.jobId ? { jobId: ctx.jobId } : {}),
    ...(ctx.queue ? { queue: ctx.queue } : {}),
    ...(ctx.institutionId ? { institutionId: ctx.institutionId } : {}),
    ...(ctx.requestId ? { requestId: ctx.requestId } : {}),
  });
}
