import { z } from 'zod';

export const webClientSchema = z.object({
  apiUrl: z.string().url().default('http://localhost:3001'),
  wsUrl: z.string().url().default('http://localhost:3001'),
  appName: z.string().min(1).default('Slotly'),
});

export type WebClientConfig = z.infer<typeof webClientSchema>;

export const webServerSchema = webClientSchema.extend({
  nodeEnv: z.enum(['development', 'test', 'production']).default('development'),
  internalApiUrl: z.string().url().optional(),
});

export type WebServerConfig = z.infer<typeof webServerSchema>;
