import { z } from 'zod';

export const webClientSchema = z.object({
  apiUrl: z.string().url().default('http://localhost:3001'),
  wsUrl: z.string().url().default('http://localhost:3001'),
  appName: z.string().min(1).default('Slotly'),
  featureGoogleOauth: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  featureAiAssistant: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
});

export type WebClientConfig = z.infer<typeof webClientSchema>;

export const webServerSchema = webClientSchema.extend({
  nodeEnv: z.enum(['development', 'test', 'production']).default('development'),
  internalApiUrl: z.string().url().optional(),
  cookieName: z.string().min(1).default('slotly_access'),
  sessionCheckTimeoutMs: z.coerce.number().int().min(200).max(10000).default(1500),
});

export type WebServerConfig = z.infer<typeof webServerSchema>;
