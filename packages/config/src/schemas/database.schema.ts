import { z } from 'zod';

export const databaseSchema = z.object({
  mongoUri: z.string({ required_error: 'MONGO_URI is required' }).min(1, 'MONGO_URI is required'),
  mongoDb: z.string().min(1).optional(),
  replicaSet: z.string().min(1).optional(),
  maxPoolSize: z.coerce.number().int().min(1).max(500).default(20),
  minPoolSize: z.coerce.number().int().min(0).max(100).default(2),
  writeConcern: z.enum(['majority', '1']).default('majority'),
});

export type DatabaseConfig = z.infer<typeof databaseSchema>;
