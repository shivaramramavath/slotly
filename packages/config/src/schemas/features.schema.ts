import { z } from 'zod';

export const featuresSchema = z.object({
  aiAssistant: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  canvasPresence: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  cachePhase2: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type FeaturesConfig = z.infer<typeof featuresSchema>;
