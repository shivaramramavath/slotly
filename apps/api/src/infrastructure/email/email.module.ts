import { Global, Module, type DynamicModule } from '@nestjs/common';
import { AppConfigService } from '../../config/config.service.js';
import type { IEmailProvider } from '../../shared/application/interfaces/email-provider.port.js';
import { CORE_TOKENS } from '../../shared/application/interfaces/tokens.js';
import { BrevoEmailAdapter } from './brevo-email.adapter.js';
import { NodemailerEmailAdapter } from './nodemailer-email.adapter.js';

@Global()
@Module({})
export class EmailModule {
  static forRootAsync(override?: IEmailProvider): DynamicModule {
    return {
      module: EmailModule,
      providers: [
        override
          ? { provide: CORE_TOKENS.EMAIL_PROVIDER, useValue: override }
          : {
              provide: CORE_TOKENS.EMAIL_PROVIDER,
              useFactory: (config: AppConfigService): IEmailProvider => {
                if (config.app.nodeEnv !== 'production' && config.mail.transport === 'smtp') {
                  return new NodemailerEmailAdapter({
                    host: config.mail.smtpHost,
                    port: config.mail.smtpPort,
                    secure: config.mail.smtpSecure,
                    user: config.mail.smtpUser,
                    pass: config.mail.smtpPass,
                    senderEmail: config.mail.senderEmail,
                    senderName: config.mail.senderName,
                  });
                }
                return new BrevoEmailAdapter({
                  apiKey: config.mail.brevoApiKey ?? '',
                  senderEmail: config.mail.senderEmail,
                  senderName: config.mail.senderName,
                });
              },
              inject: [AppConfigService],
            },
      ],
      exports: [CORE_TOKENS.EMAIL_PROVIDER],
    };
  }
}
