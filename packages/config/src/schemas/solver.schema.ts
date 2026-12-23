import { z } from 'zod';

export const solverSchema = z.object({
  engine: z.enum(['in-process']).default('in-process'),
  executionTarget: z.enum(['api', 'worker']).default('api'),
  timeoutMs: z.coerce.number().int().positive().default(30000),
  maxAlternatives: z.coerce.number().int().min(1).max(10).default(3),
  defaultSeed: z.coerce.number().int().nonnegative().default(42),
  poolSize: z.coerce.number().int().min(1).max(32).default(2),
  maxQueueSize: z.coerce.number().int().min(1).max(500).default(32),
  maxPerInstitution: z.coerce.number().int().min(1).max(16).default(2),
  workerMaxMemoryMb: z.coerce.number().int().min(128).max(4096).default(512),
});

export type SolverConfig = z.infer<typeof solverSchema>;
