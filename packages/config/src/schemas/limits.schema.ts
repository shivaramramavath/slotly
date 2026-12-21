import { z } from 'zod';

export const limitsSchema = z.object({
  rateLimitTtlMs: z.coerce.number().int().positive().default(60000),
  rateLimitMax: z.coerce.number().int().positive().default(120),
  authRateLimitMax: z.coerce.number().int().min(1).max(1000).default(10),
  loginMaxAttempts: z.coerce.number().int().min(1).max(50).default(10),
  loginLockoutMinutes: z.coerce.number().int().min(1).max(1440).default(15),
  maxPayloadBytes: z.coerce.number().int().positive().default(1048576),
  socketBatchSize: z.coerce.number().int().positive().default(50),
  aiOpsCap: z.coerce.number().int().positive().default(25),
});

export type LimitsConfig = z.infer<typeof limitsSchema>;
