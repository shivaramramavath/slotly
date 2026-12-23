import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import type { AppConfigService } from '../config/config.service.js';
import { GlobalExceptionFilter } from '../shared/common/filters/global-exception.filter.js';

export function configureApp(app: INestApplication, cfg: AppConfigService): void {
  app.useLogger(app.get(Logger));
  app.use(cookieParser());
  app.use(helmet());

  app.enableCors({
    origin: cfg.app.corsOrigins,
    credentials: true,
  });

  app.useGlobalFilters(new GlobalExceptionFilter());
}
