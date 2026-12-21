import { z } from 'zod';

export const limitsSchema = z.object({
  rateLimitTtlMs: z.coerce.number().int().positive().default(60000),
  rateLimitMax: z.coerce.number().int().positive().default(120),
  maxPayloadBytes: z.coerce.number().int().positive().default(1048576),
  socketBatchSize: z.coerce.number().int().positive().default(50),
  aiOpsCap: z.coerce.number().int().positive().default(25),
});

export type LimitsConfig = z.infer<typeof limitsSchema>;
