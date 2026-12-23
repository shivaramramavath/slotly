import 'reflect-metadata';
import 'dotenv/config';
import { createApp } from './bootstrap/app.factory.js';
import { configureApp } from './bootstrap/configure-app.js';
import { registerShutdownHooks } from './bootstrap/shutdown.js';
import { AppConfigService } from './config/config.service.js';
import { initTelemetry } from './infrastructure/observability/tracing/otel.js';

async function bootstrap() {
  const app = await createApp();
  const cfg = app.get(AppConfigService);
  initTelemetry(cfg.observability.otelEnabled);
  configureApp(app, cfg);
  registerShutdownHooks(app);
  await app.listen(cfg.app.port);
}

bootstrap().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
