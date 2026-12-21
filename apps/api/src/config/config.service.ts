import { Inject, Injectable } from '@nestjs/common';
import type {
  AiConfig,
  AppConfig,
  AppSectionConfig,
  AuthConfig,
  CacheConfig,
  DatabaseConfig,
  FeaturesConfig,
  LimitsConfig,
  MailConfig,
  ObservabilityConfig,
  QueueConfig,
  RedisConfig,
  SolverConfig,
  StorageConfig,
} from '@slotly/config';

export const APP_CONFIG_TOKEN = Symbol('APP_CONFIG_TOKEN');

@Injectable()
export class AppConfigService {
  constructor(@Inject(APP_CONFIG_TOKEN) private readonly config: AppConfig) {}

  get raw(): AppConfig {
    return this.config;
  }

  get app(): AppSectionConfig {
    return this.config.app;
  }

  get database(): DatabaseConfig {
    return this.config.database;
  }

  get redis(): RedisConfig {
    return this.config.redis;
  }

  get auth(): AuthConfig {
    return this.config.auth;
  }

  get mail(): MailConfig {
    return this.config.mail;
  }

  get storage(): StorageConfig {
    return this.config.storage;
  }

  get solver(): SolverConfig {
    return this.config.solver;
  }

  get ai(): AiConfig {
    return this.config.ai;
  }

  get queue(): QueueConfig {
    return this.config.queue;
  }

  get cache(): CacheConfig {
    return this.config.cache;
  }

  get limits(): LimitsConfig {
    return this.config.limits;
  }

  get features(): FeaturesConfig {
    return this.config.features;
  }

  get observability(): ObservabilityConfig {
    return this.config.observability;
  }
}
