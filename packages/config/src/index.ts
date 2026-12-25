import { z } from 'zod';
import { appSchema, type AppSectionConfig } from './schemas/app.schema.js';
import { databaseSchema, type DatabaseConfig } from './schemas/database.schema.js';
import { redisSchema, type RedisConfig } from './schemas/redis.schema.js';
import { authSchema, type AuthConfig } from './schemas/auth.schema.js';
import { mailSchema, type MailConfig } from './schemas/mail.schema.js';
import { storageSchema, type StorageConfig } from './schemas/storage.schema.js';
import { solverSchema, type SolverConfig } from './schemas/solver.schema.js';
import { aiSchema, type AiConfig } from './schemas/ai.schema.js';
import { queueSchema, type QueueConfig } from './schemas/queue.schema.js';
import { cacheSchema, type CacheConfig } from './schemas/cache.schema.js';
import { limitsSchema, type LimitsConfig } from './schemas/limits.schema.js';
import { featuresSchema, type FeaturesConfig } from './schemas/features.schema.js';
import {
  observabilitySchema,
  type ObservabilityConfig,
} from './schemas/observability.schema.js';
import {
  webClientSchema,
  webServerSchema,
  type WebClientConfig,
  type WebServerConfig,
} from './schemas/web.schema.js';

export * from './schemas/app.schema.js';
export * from './schemas/database.schema.js';
export * from './schemas/redis.schema.js';
export * from './schemas/auth.schema.js';
export * from './schemas/mail.schema.js';
export * from './schemas/storage.schema.js';
export * from './schemas/solver.schema.js';
export * from './schemas/ai.schema.js';
export * from './schemas/queue.schema.js';
export * from './schemas/cache.schema.js';
export * from './schemas/limits.schema.js';
export * from './schemas/features.schema.js';
export * from './schemas/observability.schema.js';
export * from './schemas/web.schema.js';

export class ConfigValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigValidationError';
  }
}

export interface AppConfig {
  readonly app: AppSectionConfig;
  readonly database: DatabaseConfig;
  readonly redis: RedisConfig;
  readonly auth: AuthConfig;
  readonly mail: MailConfig;
  readonly storage: StorageConfig;
  readonly solver: SolverConfig;
  readonly ai: AiConfig;
  readonly queue: QueueConfig;
  readonly cache: CacheConfig;
  readonly limits: LimitsConfig;
  readonly features: FeaturesConfig;
  readonly observability: ObservabilityConfig;
}

export interface WorkerConfig {
  readonly app: AppSectionConfig;
  readonly database: DatabaseConfig;
  readonly redis: RedisConfig;
  readonly mail: MailConfig;
  readonly storage: StorageConfig;
  readonly solver: SolverConfig;
  readonly queue: QueueConfig;
  readonly observability: ObservabilityConfig;
}

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const val of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(val);
    }
  }
  return obj;
}

function isWeakSecret(val: string | undefined): boolean {
  if (!val) return true;
  const lower = val.toLowerCase();
  return (
    val.length < 32 ||
    lower.includes('dev-') ||
    lower.includes('change') ||
    lower.includes('example') ||
    lower.includes('placeholder') ||
    lower.includes('your-') ||
    lower.includes('password') ||
    lower.includes('minioadmin') ||
    lower === 'secret'
  );
}

function validateCorsOrigins(origins: string[], nodeEnv: string, ctx: z.RefinementCtx) {
  for (const origin of origins) {
    if (origin === '*') {
      if (nodeEnv === 'production') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['app', 'CORS_ORIGINS'],
          message: 'Wildcard CORS origin (*) is forbidden in production',
        });
      }
      continue;
    }
    try {
      const parsed = new URL(origin);
      if (parsed.pathname !== '/' && parsed.pathname !== '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['app', 'CORS_ORIGINS'],
          message: `CORS origin must not include a path (${origin})`,
        });
      }
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['app', 'CORS_ORIGINS'],
        message: `Invalid CORS origin URL: ${origin}`,
      });
    }
  }
}

function decodeKeyBytes(raw: string): number {
  const hexMatch = /^[0-9a-fA-F]{64}$/.test(raw);
  if (hexMatch) return 32;
  try {
    return Buffer.from(raw, 'base64').length;
  } catch {
    return Buffer.byteLength(raw, 'utf8');
  }
}

const appConfigRawSchema = z
  .object({
    app: appSchema,
    database: databaseSchema,
    redis: redisSchema,
    auth: authSchema,
    mail: mailSchema,
    storage: storageSchema,
    solver: solverSchema,
    ai: aiSchema,
    queue: queueSchema,
    cache: cacheSchema,
    limits: limitsSchema,
    features: featuresSchema,
    observability: observabilitySchema,
  })
  .superRefine((cfg, ctx) => {
    validateCorsOrigins(cfg.app.corsOrigins, cfg.app.nodeEnv, ctx);

    if (cfg.auth.jwtAccessSecret === cfg.auth.jwtRefreshSecret) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['auth', 'JWT_REFRESH_SECRET'],
        message: 'JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must differ',
      });
    }
    if (cfg.auth.cookieSameSite === 'none' && !cfg.auth.cookieSecure) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['auth', 'COOKIE_SAME_SITE'],
        message: 'COOKIE_SAME_SITE=none requires COOKIE_SECURE=true',
      });
    }
    if (Boolean(cfg.mail.smtpUser) !== Boolean(cfg.mail.smtpPass)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mail', 'SMTP_USER'],
        message: 'SMTP_USER and SMTP_PASS must be set together or both omitted',
      });
    }
    if (cfg.auth.featureGoogleOauth) {
      if (!cfg.auth.googleClientId || !cfg.auth.googleClientSecret || !cfg.auth.googleRedirectUri) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['auth', 'GOOGLE_CLIENT_ID'],
          message: 'GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI are required when FEATURE_GOOGLE_OAUTH=true',
        });
      }
    }
    if (cfg.auth.featureTwoFactor && decodeKeyBytes(cfg.auth.totpEncryptionKey) !== 32) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['auth', 'TOTP_ENCRYPTION_KEY'],
        message: 'TOTP_ENCRYPTION_KEY must decode to 32 bytes when FEATURE_TWO_FACTOR=true',
      });
    }
    if (cfg.observability.otelEnabled && !cfg.observability.otelEndpoint) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['observability', 'OTEL_EXPORTER_OTLP_ENDPOINT'],
        message: 'OTEL_EXPORTER_OTLP_ENDPOINT is required when OTEL_ENABLED=true',
      });
    }
    if (cfg.mail.transport === 'brevo' && !cfg.mail.brevoApiKey) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mail', 'BREVO_API_KEY'],
        message: 'BREVO_API_KEY is required when EMAIL_PROVIDER/MAIL_TRANSPORT=brevo',
      });
    }

    if (cfg.app.nodeEnv !== 'production') return;

    if (!cfg.app.baseUrl.startsWith('https://')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['app', 'APP_URL'],
        message: 'Production requires an HTTPS public URL',
      });
    }
    if (!cfg.auth.cookieSecure) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['auth', 'COOKIE_SECURE'],
        message: 'Production requires COOKIE_SECURE=true',
      });
    }
    if (cfg.app.logLevel === 'debug' || cfg.app.logLevel === 'trace') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['app', 'LOG_LEVEL'],
        message: 'Production log level cannot be debug or trace',
      });
    }
    if (cfg.mail.transport !== 'brevo') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mail', 'EMAIL_PROVIDER'],
        message: 'Production requires EMAIL_PROVIDER=brevo (smtp dev transport is rejected)',
      });
    }
    if (cfg.ai.enabled && !cfg.ai.groqApiKey) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ai', 'GROQ_API_KEY'],
        message: 'GROQ_API_KEY is required when AI_ENABLED=true in production',
      });
    }
    if (isWeakSecret(cfg.auth.jwtAccessSecret)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['auth', 'JWT_ACCESS_SECRET'],
        message: 'Production requires a strong 32+ char JWT_ACCESS_SECRET',
      });
    }
    if (isWeakSecret(cfg.auth.jwtRefreshSecret)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['auth', 'JWT_REFRESH_SECRET'],
        message: 'Production requires a strong 32+ char JWT_REFRESH_SECRET',
      });
    }
    if (isWeakSecret(cfg.auth.csrfSecret)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['auth', 'CSRF_SECRET'],
        message: 'Production requires a strong 32+ char CSRF_SECRET',
      });
    }
    if (isWeakSecret(cfg.storage.secretKey)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['storage', 'S3_SECRET_KEY'],
        message: 'Production requires a non-default S3_SECRET_KEY',
      });
    }
  });

const workerConfigRawSchema = z
  .object({
    app: appSchema,
    database: databaseSchema,
    redis: redisSchema,
    mail: mailSchema,
    storage: storageSchema,
    solver: solverSchema,
    queue: queueSchema,
    observability: observabilitySchema,
  })
  .superRefine((cfg, ctx) => {
    if (Boolean(cfg.mail.smtpUser) !== Boolean(cfg.mail.smtpPass)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mail', 'SMTP_USER'],
        message: 'SMTP_USER and SMTP_PASS must be set together or both omitted',
      });
    }
    if (cfg.app.nodeEnv !== 'production') return;
    if (cfg.mail.transport !== 'brevo') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mail', 'EMAIL_PROVIDER'],
        message: 'Production requires EMAIL_PROVIDER=brevo',
      });
    }
    if (!cfg.mail.brevoApiKey) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mail', 'BREVO_API_KEY'],
        message: 'BREVO_API_KEY is required when EMAIL_PROVIDER=brevo in production',
      });
    }
  });

function mapRawEnvToSections(rawEnv: Record<string, string | undefined>) {
  const env: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(rawEnv)) {
    env[k] = v === '' ? undefined : v;
  }
  const explicitBaseUrl =
    env.APP_URL ??
    (env.BASE_URL && /^https?:\/\//i.test(env.BASE_URL) ? env.BASE_URL : undefined);
  return {
    app: {
      nodeEnv: env.NODE_ENV,
      port: env.PORT,
      baseUrl: explicitBaseUrl,
      apiPublicUrl: env.API_PUBLIC_URL,
      logLevel: env.LOG_LEVEL,
      corsOrigins: env.CORS_ORIGINS,
      trustProxy: env.TRUST_PROXY,
    },
    database: {
      mongoUri: env.MONGO_URI,
      mongoDb: env.MONGO_DB ?? env.MONGO_DB_NAME,
      replicaSet: env.MONGO_REPLICA_SET,
      maxPoolSize: env.MONGO_MAX_POOL_SIZE,
      minPoolSize: env.MONGO_MIN_POOL_SIZE,
      writeConcern: env.MONGO_WRITE_CONCERN,
    },
    redis: {
      url: env.REDIS_URL,
      keyPrefix: env.REDIS_KEY_PREFIX,
      tls: env.REDIS_TLS,
      cluster: env.REDIS_CLUSTER,
    },
    auth: {
      jwtAccessSecret: env.JWT_ACCESS_SECRET,
      jwtRefreshSecret: env.JWT_REFRESH_SECRET,
      jwtAccessTtlSeconds: env.JWT_ACCESS_TTL_SECONDS,
      jwtRefreshTtlSeconds:
        env.JWT_REFRESH_TTL_SECONDS ??
        (env.JWT_REFRESH_TTL_DAYS ? Number(env.JWT_REFRESH_TTL_DAYS) * 86400 : undefined),
      jwtRefreshMaxTtlSeconds:
        env.JWT_REFRESH_MAX_TTL_SECONDS ??
        (env.JWT_REFRESH_MAX_TTL_DAYS ? Number(env.JWT_REFRESH_MAX_TTL_DAYS) * 86400 : undefined),
      jwtRefreshGraceSeconds: env.JWT_REFRESH_GRACE_SECONDS,
      cookieName: env.COOKIE_NAME,
      cookieDomain: env.COOKIE_DOMAIN,
      cookieSameSite: env.COOKIE_SAME_SITE,
      cookieSecure: env.COOKIE_SECURE,
      argon2MemoryCost: env.ARGON2_MEMORY_KIB ?? env.ARGON2_MEMORY_COST,
      argon2TimeCost: env.ARGON2_TIME_COST,
      argon2Parallelism: env.ARGON2_PARALLELISM,
      invitationTtlDays: env.INVITATION_TTL_DAYS,
      emailVerifyTtlHours: env.EMAIL_VERIFY_TTL_HOURS,
      passwordResetTtlMinutes: env.PASSWORD_RESET_TTL_MINUTES,
      featureTwoFactor: env.FEATURE_TWO_FACTOR,
      csrfSecret: env.CSRF_SECRET,
      googleClientId: env.GOOGLE_CLIENT_ID,
      googleClientSecret: env.GOOGLE_CLIENT_SECRET,
      googleCallbackUrl: env.GOOGLE_CALLBACK_URL ?? env.GOOGLE_REDIRECT_URI,
      googleRedirectUri: env.GOOGLE_REDIRECT_URI ?? env.GOOGLE_CALLBACK_URL,
      oauthStateTtlSeconds: env.OAUTH_STATE_TTL_SECONDS,
      featureGoogleOauth: env.FEATURE_GOOGLE_OAUTH,
      totpEncryptionKey: env.TOTP_ENCRYPTION_KEY,
    },
    mail: {
      transport: env.EMAIL_PROVIDER ?? env.MAIL_TRANSPORT,
      brevoApiKey: env.BREVO_API_KEY,
      senderName: env.EMAIL_SENDER_NAME ?? env.BREVO_SENDER_NAME,
      senderEmail: env.EMAIL_SENDER_ADDRESS ?? env.BREVO_SENDER_EMAIL,
      webhookToken: env.BREVO_WEBHOOK_TOKEN,
      smtpHost: env.SMTP_HOST,
      smtpPort: env.SMTP_PORT,
      smtpUser: env.SMTP_USER,
      smtpPass: env.SMTP_PASS,
      smtpSecure: env.SMTP_SECURE,
      templates: {
        verifyEmail: env.BREVO_TEMPLATE_VERIFY_EMAIL,
        invitation: env.BREVO_TEMPLATE_INVITATION,
        invitationReminder: env.BREVO_TEMPLATE_INVITATION_REMINDER,
        resetPassword: env.BREVO_TEMPLATE_RESET_PASSWORD,
        generationFinished: env.BREVO_TEMPLATE_GENERATION_FINISHED,
        generationFailed: env.BREVO_TEMPLATE_GENERATION_FAILED,
        accountSuspended: env.BREVO_TEMPLATE_ACCOUNT_SUSPENDED,
        passwordChanged: env.BREVO_TEMPLATE_PASSWORD_CHANGED,
      },
    },
    storage: {
      endpoint: env.S3_ENDPOINT,
      bucket: env.S3_BUCKET,
      region: env.S3_REGION,
      accessKey: env.S3_ACCESS_KEY,
      secretKey: env.S3_SECRET_KEY,
      signedUrlTtlSeconds: env.S3_SIGNED_URL_TTL_SECONDS,
    },
    solver: {
      engine: env.SOLVER_ENGINE,
      executionTarget: env.SOLVER_EXECUTION_TARGET,
      timeoutMs: env.SOLVER_TIMEOUT_MS,
      maxAlternatives: env.SOLVER_MAX_ALTERNATIVES,
      defaultSeed: env.SOLVER_DEFAULT_SEED,
      poolSize: env.SOLVER_POOL_SIZE,
      maxQueueSize: env.SOLVER_MAX_QUEUE_SIZE,
      maxPerInstitution: env.SOLVER_MAX_PER_INSTITUTION,
      workerMaxMemoryMb: env.SOLVER_WORKER_MAX_MEMORY_MB,
    },
    ai: {
      enabled: env.AI_ENABLED,
      provider: env.AI_PROVIDER,
      groqApiKey: env.GROQ_API_KEY,
      planModel: env.GROQ_PLAN_MODEL,
      fastModel: env.GROQ_FAST_MODEL,
      dailyTokenBudget: env.AI_DAILY_TOKEN_BUDGET,
      maxOpsPerProposal: env.AI_MAX_OPS_PER_PROPOSAL,
    },
    queue: {
      emailQueue: env.QUEUE_EMAIL_NAME,
      generationQueue: env.QUEUE_GENERATION_NAME,
      generationDlq: env.QUEUE_GENERATION_DLQ_NAME,
      importQueue: env.QUEUE_IMPORT_NAME,
      exportQueue: env.QUEUE_EXPORT_NAME,
      outboxQueue: env.QUEUE_OUTBOX_NAME,
      publishQueue: env.QUEUE_PUBLISH_NAME,
      cacheQueue: env.QUEUE_CACHE_NAME,
      analyticsQueue: env.QUEUE_ANALYTICS_NAME,
      notificationsQueue: env.QUEUE_NOTIFICATIONS_NAME,
      maintenanceQueue: env.QUEUE_MAINTENANCE_NAME,
      reconcileQueue: env.QUEUE_RECONCILE_NAME,
      cronQueue: env.QUEUE_CRON_NAME,
      emailConcurrency: env.QUEUE_EMAIL_CONCURRENCY,
      generationConcurrency: env.QUEUE_GENERATION_CONCURRENCY,
      defaultConcurrency: env.QUEUE_DEFAULT_CONCURRENCY,
      retryAttempts: env.QUEUE_RETRY_ATTEMPTS,
      backoffMs: env.QUEUE_BACKOFF_MS,
      outboxPollIntervalMs: env.OUTBOX_POLL_INTERVAL_MS,
      workerHealthPort: env.WORKER_HEALTH_PORT,
      minuteReconcileCron: env.CRON_MINUTE_RECONCILE,
      hourlyMaintenanceCron: env.CRON_HOURLY_MAINTENANCE,
      nightlyRollupCron: env.CRON_NIGHTLY_ROLLUP,
      dailySuspensionCron: env.CRON_DAILY_SUSPENSION,
    },
    cache: {
      resourceTtlSeconds: env.CACHE_RESOURCE_TTL_SECONDS,
      blueprintTtlSeconds: env.CACHE_BLUEPRINT_TTL_SECONDS,
      timetableTtlSeconds: env.CACHE_TIMETABLE_TTL_SECONDS,
      jitterPercent: env.CACHE_JITTER_PERCENT,
      l1MaxItems: env.CACHE_L1_MAX_ITEMS,
      phase1Enabled: env.CACHE_PHASE_1_ENABLED,
      phase2Enabled: env.CACHE_PHASE_2_ENABLED,
    },
    limits: {
      rateLimitTtlMs: env.RATE_LIMIT_TTL_MS,
      rateLimitMax: env.RATE_LIMIT_MAX,
      authRateLimitMax: env.AUTH_RATE_LIMIT_MAX,
      loginMaxAttempts: env.LOGIN_MAX_ATTEMPTS,
      loginLockoutMinutes: env.LOGIN_LOCKOUT_MINUTES,
      maxPayloadBytes: env.MAX_PAYLOAD_BYTES,
      socketBatchSize: env.SOCKET_BATCH_SIZE,
      aiOpsCap: env.AI_OPS_CAP,
    },
    features: {
      aiAssistant: env.FEATURE_AI_ASSISTANT,
      canvasPresence: env.FEATURE_CANVAS_PRESENCE,
      cachePhase2: env.FEATURE_CACHE_PHASE_2,
    },
    observability: {
      otelEnabled: env.OTEL_ENABLED,
      otelEndpoint: env.OTEL_EXPORTER_OTLP_ENDPOINT,
      sentryDsn: env.SENTRY_DSN,
      serviceName: env.SERVICE_NAME,
    },
  };
}

function formatZodIssues(issues: z.ZodIssue[]): string {
  return issues
    .map((issue) => {
      const key = issue.path.length > 0 ? issue.path.join('.') : '(root)';
      return `  - ${key}: ${issue.message}`;
    })
    .join('\n');
}

export function loadConfig<T extends z.ZodTypeAny>(
  schema: T,
  env: Record<string, string | undefined> = process.env,
): z.infer<T> {
  const result = schema.safeParse(env);
  if (!result.success) {
    throw new ConfigValidationError(
      `Invalid environment configuration:\n${formatZodIssues(result.error.issues)}`,
    );
  }
  return result.data;
}

export function parseAppConfig(
  env: Record<string, string | undefined> = process.env,
): AppConfig {
  const mapped = mapRawEnvToSections(env);
  const result = appConfigRawSchema.safeParse(mapped);
  if (!result.success) {
    throw new ConfigValidationError(
      `Invalid API configuration:\n${formatZodIssues(result.error.issues)}`,
    );
  }
  return deepFreeze(result.data) as AppConfig;
}

export function parseWorkerConfig(
  env: Record<string, string | undefined> = process.env,
): WorkerConfig {
  const mapped = mapRawEnvToSections(env);
  const result = workerConfigRawSchema.safeParse({
    app: mapped.app,
    database: mapped.database,
    redis: mapped.redis,
    mail: mapped.mail,
    storage: mapped.storage,
    solver: mapped.solver,
    queue: mapped.queue,
    observability: {
      ...mapped.observability,
      serviceName: mapped.observability.serviceName ?? 'slotly-worker',
    },
  });
  if (!result.success) {
    throw new ConfigValidationError(
      `Invalid Worker configuration:\n${formatZodIssues(result.error.issues)}`,
    );
  }
  return deepFreeze(result.data) as WorkerConfig;
}

export function parseWebClientConfig(
  env: Record<string, string | undefined> = process.env,
): WebClientConfig {
  const result = webClientSchema.safeParse({
    apiUrl: env.NEXT_PUBLIC_API_URL,
    wsUrl: env.NEXT_PUBLIC_WS_URL ?? env.NEXT_PUBLIC_API_URL,
    appName: env.NEXT_PUBLIC_APP_NAME,
    featureGoogleOauth: env.NEXT_PUBLIC_FEATURE_GOOGLE_OAUTH,
    featureAiAssistant: env.NEXT_PUBLIC_FEATURE_AI_ASSISTANT,
  });
  if (!result.success) {
    throw new ConfigValidationError(
      `Invalid Web Client configuration:\n${formatZodIssues(result.error.issues)}`,
    );
  }
  return deepFreeze(result.data);
}

export function parseWebServerConfig(
  env: Record<string, string | undefined> = process.env,
): WebServerConfig {
  const result = webServerSchema.safeParse({
    nodeEnv: env.NODE_ENV,
    apiUrl: env.NEXT_PUBLIC_API_URL,
    wsUrl: env.NEXT_PUBLIC_WS_URL ?? env.NEXT_PUBLIC_API_URL,
    appName: env.NEXT_PUBLIC_APP_NAME,
    featureGoogleOauth: env.NEXT_PUBLIC_FEATURE_GOOGLE_OAUTH,
    featureAiAssistant: env.NEXT_PUBLIC_FEATURE_AI_ASSISTANT,
    internalApiUrl: env.INTERNAL_API_URL,
    cookieName: env.SESSION_COOKIE_NAME ?? env.COOKIE_NAME,
    sessionCheckTimeoutMs: env.SESSION_CHECK_TIMEOUT_MS,
  });
  if (!result.success) {
    throw new ConfigValidationError(
      `Invalid Web Server configuration:\n${formatZodIssues(result.error.issues)}`,
    );
  }
  return deepFreeze(result.data);
}

export const ENV_EXAMPLE_ENTRIES: ReadonlyArray<{
  section: string;
  key: string;
  example: string;
  requiredInProd?: boolean;
}> = [
  { section: 'App', key: 'NODE_ENV', example: 'development' },
  { section: 'App', key: 'PORT', example: '3001' },
  { section: 'App', key: 'BASE_URL', example: 'http://localhost:3000', requiredInProd: true },
  { section: 'App', key: 'LOG_LEVEL', example: 'info' },
  { section: 'App', key: 'CORS_ORIGINS', example: 'http://localhost:3000' },
  { section: 'App', key: 'TRUST_PROXY', example: 'false' },
  { section: 'Database', key: 'MONGO_URI', example: 'mongodb://127.0.0.1:27017/slotly?replicaSet=rs0', requiredInProd: true },
  { section: 'Database', key: 'MONGO_DB', example: 'slotly' },
  { section: 'Database', key: 'MONGO_MAX_POOL_SIZE', example: '20' },
  { section: 'Database', key: 'MONGO_MIN_POOL_SIZE', example: '2' },
  { section: 'Database', key: 'MONGO_WRITE_CONCERN', example: 'majority' },
  { section: 'Redis', key: 'REDIS_URL', example: 'redis://127.0.0.1:6379', requiredInProd: true },
  { section: 'Redis', key: 'REDIS_KEY_PREFIX', example: 'slotly:' },
  { section: 'Redis', key: 'REDIS_TLS', example: 'false' },
  { section: 'Redis', key: 'REDIS_CLUSTER', example: 'false' },
  { section: 'Auth', key: 'JWT_ACCESS_SECRET', example: 'replace-with-32-plus-char-random-secret', requiredInProd: true },
  { section: 'Auth', key: 'JWT_REFRESH_SECRET', example: 'replace-with-32-plus-char-random-secret', requiredInProd: true },
  { section: 'Auth', key: 'CSRF_SECRET', example: 'replace-with-32-plus-char-random-secret', requiredInProd: true },
  { section: 'Auth', key: 'COOKIE_NAME', example: 'slotly_access' },
  { section: 'Auth', key: 'COOKIE_SAME_SITE', example: 'lax' },
  { section: 'Auth', key: 'COOKIE_SECURE', example: 'false' },
  { section: 'Mail', key: 'MAIL_TRANSPORT', example: 'smtp' },
  { section: 'Mail', key: 'SMTP_HOST', example: '127.0.0.1' },
  { section: 'Mail', key: 'SMTP_PORT', example: '1025' },
  { section: 'Mail', key: 'BREVO_API_KEY', example: '', requiredInProd: true },
  { section: 'Mail', key: 'BREVO_SENDER_EMAIL', example: 'no-reply@slotly.app' },
  { section: 'Mail', key: 'BREVO_SENDER_NAME', example: 'Slotly' },
  { section: 'Mail', key: 'BREVO_WEBHOOK_TOKEN', example: 'replace-with-webhook-token' },
  { section: 'Storage', key: 'S3_ENDPOINT', example: 'http://127.0.0.1:9000', requiredInProd: true },
  { section: 'Storage', key: 'S3_BUCKET', example: 'slotly-artifacts' },
  { section: 'Storage', key: 'S3_REGION', example: 'us-east-1' },
  { section: 'Storage', key: 'S3_ACCESS_KEY', example: 'minioadmin', requiredInProd: true },
  { section: 'Storage', key: 'S3_SECRET_KEY', example: 'minioadmin', requiredInProd: true },
  { section: 'Solver', key: 'SOLVER_ENGINE', example: 'in-process' },
  { section: 'Solver', key: 'SOLVER_EXECUTION_TARGET', example: 'api' },
  { section: 'Solver', key: 'SOLVER_POOL_SIZE', example: '2' },
  { section: 'Solver', key: 'SOLVER_MAX_QUEUE_SIZE', example: '32' },
  { section: 'Solver', key: 'SOLVER_MAX_PER_INSTITUTION', example: '2' },
  { section: 'Solver', key: 'SOLVER_WORKER_MAX_MEMORY_MB', example: '512' },
  { section: 'Solver', key: 'SOLVER_TIMEOUT_MS', example: '30000' },
  { section: 'AI', key: 'AI_ENABLED', example: 'true' },
  { section: 'AI', key: 'AI_PROVIDER', example: 'groq' },
  { section: 'AI', key: 'GROQ_API_KEY', example: '' },
  { section: 'AI', key: 'GROQ_PLAN_MODEL', example: 'llama-3.3-70b-versatile' },
  { section: 'AI', key: 'GROQ_FAST_MODEL', example: 'llama-3.1-8b-instant' },
  { section: 'Queues', key: 'QUEUE_EMAIL_CONCURRENCY', example: '5' },
  { section: 'Queues', key: 'QUEUE_GENERATION_CONCURRENCY', example: '2' },
  { section: 'Queues', key: 'OUTBOX_POLL_INTERVAL_MS', example: '2000' },
  { section: 'Limits', key: 'RATE_LIMIT_TTL_MS', example: '60000' },
  { section: 'Limits', key: 'RATE_LIMIT_MAX', example: '120' },
  { section: 'Observability', key: 'OTEL_ENABLED', example: 'false' },
  { section: 'Observability', key: 'SERVICE_NAME', example: 'slotly-api' },
  { section: 'Web', key: 'NEXT_PUBLIC_API_URL', example: 'http://localhost:3001' },
  { section: 'Web', key: 'NEXT_PUBLIC_WS_URL', example: 'http://localhost:3001' },
  { section: 'Web', key: 'NEXT_PUBLIC_APP_NAME', example: 'Slotly' },
];

export function renderEnvExample(): string {
  const lines: string[] = [
    '# Generated by `pnpm config:example` — do not edit manually',
    '',
  ];
  let currentSection = '';
  for (const entry of ENV_EXAMPLE_ENTRIES) {
    if (entry.section !== currentSection) {
      if (currentSection) lines.push('');
      lines.push(`# --- ${entry.section} ---`);
      currentSection = entry.section;
    }
    const suffix = entry.requiredInProd ? ' # required in production' : '';
    lines.push(`${entry.key}=${entry.example}${suffix}`);
  }
  lines.push('');
  return lines.join('\n');
}
