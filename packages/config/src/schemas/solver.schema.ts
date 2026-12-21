import { z } from 'zod';

export const solverSchema = z.object({
  url: z.string().url().default('http://127.0.0.1:8000'),
  timeoutMs: z.coerce.number().int().positive().default(30000),
  maxAlternatives: z.coerce.number().int().min(1).max(10).default(3),
  defaultSeed: z.coerce.number().int().nonnegative().default(42),
});

export type SolverConfig = z.infer<typeof solverSchema>;
