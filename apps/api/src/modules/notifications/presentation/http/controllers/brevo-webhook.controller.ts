import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Inject,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { BrevoWebhookEventSchema, type BrevoWebhookEvent } from '@slotly/contracts';
import { AppConfigService } from '../../../../../config/config.service.js';
import { ZodValidationPipe } from '../../../../../shared/common/pipes/zod-validation.pipe.js';
import { Public } from '../../../../auth/presentation/http/decorators/decorators.js';
import { INVITATION_REPO } from '../../../../auth/presentation/http/guards/auth.guard.js';
import { InvitationRepository } from '../../../../tenancy/index.js';
import { EmailLogRepository, SuppressionListRepository } from '../../../infrastructure/persistence/repositories/repositories.js';

export const EMAIL_LOG_REPO = Symbol('EMAIL_LOG_REPO');
export const SUPPRESSION_REPO = Symbol('SUPPRESSION_REPO');

@Controller('webhooks')
export class BrevoWebhookController {
  constructor(
    @Inject(EMAIL_LOG_REPO) private readonly emailLogs: EmailLogRepository,
    @Inject(SUPPRESSION_REPO) private readonly suppressions: SuppressionListRepository,
    @Inject(INVITATION_REPO) private readonly invitations: InvitationRepository,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  @Public()
  @HttpCode(200)
  @Post('brevo')
  async handleBrevo(
    @Headers('authorization') authHeader: string | undefined,
    @Body(new ZodValidationPipe(BrevoWebhookEventSchema)) event: BrevoWebhookEvent,
  ) {
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || token !== this.config.mail.webhookToken) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Invalid webhook bearer token',
      });
    }

    const headerLogId = event.headers?.['X-Slotly-Email-Log-Id'];
    const tagLogId = event.tags
      ?.find((t) => t.startsWith('emailLogId:'))
      ?.slice('emailLogId:'.length);
    const emailLogId = headerLogId ?? tagLogId;

    const tsEventUtc = new Date(event.ts_event * 1000);

    if (emailLogId) {
      await this.emailLogs.updateFromWebhook(emailLogId, event.event, tsEventUtc);

      if (event.event === 'hard_bounce' || event.event === 'blocked') {
        const log = await this.emailLogs.findById(emailLogId);
        if (log?.invitationId) {
          await this.invitations.markDeliveryFailed(
            log.invitationId,
            `Email ${event.event} at ${tsEventUtc.toISOString()}`,
          );
        }
      }
    }

    if (
      event.event === 'hard_bounce' ||
      event.event === 'unsubscribed' ||
      event.event === 'spam'
    ) {
      await this.suppressions.add(event.email, event.event);
    }

    return { received: true };
  }
}
