import 'reflect-metadata';
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { applyGlobalSetup } from './bootstrap/global-setup.js';
import { initTelemetry } from './bootstrap/otel.js';
import { AppConfigService } from './config/config.service.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const cfg = app.get(AppConfigService);
  initTelemetry(cfg.observability.otelEnabled);
  applyGlobalSetup(app, cfg);
  await app.listen(cfg.app.port);
}

bootstrap().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
