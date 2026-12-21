import { z } from 'zod';

export const observabilitySchema = z.object({
  otelEnabled: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  otelEndpoint: z.string().url().optional(),
  sentryDsn: z.string().url().optional(),
  serviceName: z.string().min(1).default('slotly-api'),
});

export type ObservabilityConfig = z.infer<typeof observabilitySchema>;
