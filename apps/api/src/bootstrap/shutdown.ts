import type { INestApplication } from '@nestjs/common';

export function registerShutdownHooks(app: INestApplication): void {
  app.enableShutdownHooks();
}
