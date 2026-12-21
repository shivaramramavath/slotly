import { z } from 'zod';

export const redisSchema = z.object({
  url: z.string({ required_error: 'REDIS_URL is required' }).min(1, 'REDIS_URL is required'),
  keyPrefix: z.string().min(1).default('slotly:'),
  tls: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  cluster: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type RedisConfig = z.infer<typeof redisSchema>;
