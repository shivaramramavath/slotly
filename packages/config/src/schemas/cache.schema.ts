import { z } from 'zod';

export const cacheSchema = z.object({
  resourceTtlSeconds: z.coerce.number().int().positive().default(300),
  blueprintTtlSeconds: z.coerce.number().int().positive().default(1800),
  timetableTtlSeconds: z.coerce.number().int().positive().default(900),
  jitterPercent: z.coerce.number().min(0).max(50).default(10),
  l1MaxItems: z.coerce.number().int().positive().default(1000),
  phase1Enabled: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  phase2Enabled: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type CacheConfig = z.infer<typeof cacheSchema>;
