import { z } from 'zod';

export const aiSchema = z.object({
  enabled: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  provider: z.enum(['groq', 'disabled']).default('groq'),
  groqApiKey: z.string().optional(),
  planModel: z.string().min(1).default('llama-3.3-70b-versatile'),
  fastModel: z.string().min(1).default('llama-3.1-8b-instant'),
  dailyTokenBudget: z.coerce.number().int().positive().default(250000),
  maxOpsPerProposal: z.coerce.number().int().positive().default(25),
});

export type AiConfig = z.infer<typeof aiSchema>;
