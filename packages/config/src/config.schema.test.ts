import { describe, expect, it } from 'vitest';
import {
  ConfigValidationError,
  parseAppConfig,
  parseWebClientConfig,
  parseWorkerConfig,
  renderEnvExample,
} from './index.js';

const validBaseEnv = {
  NODE_ENV: 'development',
  MONGO_URI: 'mongodb://127.0.0.1:27017/slotly?replicaSet=rs0',
  REDIS_URL: 'redis://127.0.0.1:6379',
};

describe('@slotly/config', () => {
  it('fails fast with all missing required variables in one error', () => {
    expect(() => parseAppConfig({ NODE_ENV: 'development' })).toThrow(ConfigValidationError);
    try {
      parseAppConfig({ NODE_ENV: 'development' });
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).toContain('MONGO_URI');
      expect(msg).toContain('REDIS_URL');
    }
  });

  it('rejects bad types (invalid PORT) cleanly', () => {
    expect(() =>
      parseAppConfig({ ...validBaseEnv, PORT: 'not-a-number' }),
    ).toThrow(ConfigValidationError);
  });

  it('enforces production strictness and refuses weak secrets without leaking values', () => {
    const weakProdEnv = {
      ...validBaseEnv,
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'dev-secret-too-short',
      JWT_REFRESH_SECRET: 'dev-refresh-secret-change-in-production-32chars',
      CSRF_SECRET: 'short',
      MAIL_TRANSPORT: 'brevo',
      S3_SECRET_KEY: 'minioadmin',
    };

    try {
      parseAppConfig(weakProdEnv);
      expect.unreachable('should have thrown');
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).toContain('JWT_ACCESS_SECRET');
      expect(msg).toContain('JWT_REFRESH_SECRET');
      expect(msg).toContain('CSRF_SECRET');
      expect(msg).toContain('BREVO_API_KEY');
      expect(msg).toContain('S3_SECRET_KEY');
      expect(msg).not.toContain('dev-secret-too-short');
    }
  });

  it('returns frozen AppConfig and matching WorkerConfig queue names', () => {
    const appCfg = parseAppConfig(validBaseEnv);
    const workerCfg = parseWorkerConfig(validBaseEnv);

    expect(Object.isFrozen(appCfg)).toBe(true);
    expect(Object.isFrozen(appCfg.queue)).toBe(true);
    expect(appCfg.queue.generationQueue).toBe(workerCfg.queue.generationQueue);
    expect(appCfg.redis.keyPrefix).toBe(workerCfg.redis.keyPrefix);
  });

  it('parses web client config and renders .env.example', () => {
    const webCfg = parseWebClientConfig({
      NEXT_PUBLIC_API_URL: 'http://localhost:3001',
    });
    expect(webCfg.apiUrl).toBe('http://localhost:3001');
    expect(renderEnvExample()).toContain('MONGO_URI=');
  });
});
