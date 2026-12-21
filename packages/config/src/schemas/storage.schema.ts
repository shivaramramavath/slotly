import { z } from 'zod';

export const storageSchema = z.object({
  endpoint: z.string().url().default('http://127.0.0.1:9000'),
  bucket: z.string().min(1).default('slotly-artifacts'),
  region: z.string().min(1).default('us-east-1'),
  accessKey: z.string().min(1).default('minioadmin'),
  secretKey: z.string().min(1).default('minioadmin'),
  signedUrlTtlSeconds: z.coerce.number().int().positive().default(900),
});

export type StorageConfig = z.infer<typeof storageSchema>;
