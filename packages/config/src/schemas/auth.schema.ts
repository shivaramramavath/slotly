import { z } from 'zod';

export const authSchema = z.object({
  jwtAccessSecret: z
    .string()
    .min(16, 'JWT_ACCESS_SECRET must be at least 16 characters')
    .default('dev-access-secret-change-in-production-32chars'),
  jwtRefreshSecret: z
    .string()
    .min(16, 'JWT_REFRESH_SECRET must be at least 16 characters')
    .default('dev-refresh-secret-change-in-production-32chars'),
  jwtAccessTtlSeconds: z.coerce.number().int().positive().default(900),
  jwtRefreshTtlSeconds: z.coerce.number().int().positive().default(60 * 60 * 24 * 30),
  jwtRefreshMaxTtlSeconds: z.coerce.number().int().positive().default(60 * 60 * 24 * 90),
  jwtRefreshGraceSeconds: z.coerce.number().int().min(0).max(120).default(20),
  cookieName: z.string().min(1).default('slotly_access'),
  cookieDomain: z.string().optional(),
  cookieSameSite: z.enum(['lax', 'strict', 'none']).default('lax'),
  cookieSecure: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  argon2MemoryCost: z.coerce.number().int().min(8192).max(1_048_576).default(19456),
  argon2TimeCost: z.coerce.number().int().min(1).max(10).default(2),
  argon2Parallelism: z.coerce.number().int().min(1).max(16).default(1),
  invitationTtlDays: z.coerce.number().int().min(1).max(30).default(7),
  emailVerifyTtlHours: z.coerce.number().int().min(1).max(168).default(24),
  passwordResetTtlMinutes: z.coerce.number().int().min(5).max(1440).default(60),
  featureTwoFactor: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  csrfSecret: z.string().min(16).default('dev-csrf-secret-change-in-production-32chars'),
  googleClientId: z.string().optional(),
  googleClientSecret: z.string().optional(),
  googleCallbackUrl: z.string().url().optional(),
  googleRedirectUri: z.string().url().optional(),
  oauthStateTtlSeconds: z.coerce.number().int().min(60).max(1800).default(600),
  featureGoogleOauth: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  totpEncryptionKey: z.string().min(16).default('dev-totp-enc-secret-change-in-production-32'),
});

export type AuthConfig = z.infer<typeof authSchema>;
