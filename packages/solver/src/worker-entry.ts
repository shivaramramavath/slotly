import { parentPort } from 'node:worker_threads';
import { ConstraintPropagationEngine } from './engine.js';
import type { WorkerInboundMessage, WorkerOutboundMessage } from './types.js';

const engine = new ConstraintPropagationEngine();
const cancelledRuns = new Set<string>();

if (parentPort) {
  parentPort.on('message', (msg: WorkerInboundMessage) => {
    if (msg.type === 'cancel' && msg.runId) {
      cancelledRuns.add(msg.runId);
      return;
    }

    if (msg.type === 'solve' && msg.request) {
      const req = msg.request;
      try {
        const response = engine.solve(req, {
          shouldCancel: () => cancelledRuns.has(req.runId),
          onProgress: (event) => {
            const out: WorkerOutboundMessage = {
              type: 'progress',
              jobId: msg.jobId,
              event,
            };
            parentPort?.postMessage(out);
          },
        });
        cancelledRuns.delete(req.runId);
        const out: WorkerOutboundMessage = {
          type: 'result',
          jobId: msg.jobId,
          response,
        };
        parentPort?.postMessage(out);
      } catch (err) {
        cancelledRuns.delete(req.runId);
        const out: WorkerOutboundMessage = {
          type: 'error',
          jobId: msg.jobId,
          error: err instanceof Error ? err.message : String(err),
        };
        parentPort?.postMessage(out);
      }
    }
  });
}
