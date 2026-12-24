import {
  EmailTemplateParamsSchemas,
  type EmailTemplateKey,
} from '@slotly/contracts';
import type {
  EmailMessage,
  EmailSendResult,
  IEmailProvider,
} from '../../../../shared/application/interfaces/email-provider.port.js';

export interface BrevoAdapterConfig {
  apiKey: string;
  senderEmail: string;
  senderName: string;
  templateIds: Record<EmailTemplateKey, number>;
}

export class BrevoEmailAdapter implements IEmailProvider {
  constructor(private readonly config: BrevoAdapterConfig) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': this.config.apiKey,
        ...(message.idempotencyKey ? { 'Idempotency-Key': message.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        sender: { email: this.config.senderEmail, name: this.config.senderName },
        to: [{ email: message.to }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
        tags: message.tags,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Brevo API error (${res.status}): ${text}`);
    }

    const data = (await res.json()) as { messageId?: string };
    return {
      messageId: data.messageId ?? 'brevo_unknown',
      provider: 'brevo',
      accepted: true,
    };
  }

  async sendTemplate<K extends EmailTemplateKey>(
    templateKey: K,
    to: string,
    params: unknown,
    options?: {
      tags?: string[];
      headers?: Record<string, string>;
      idempotencyKey?: string;
    },
  ): Promise<EmailSendResult> {
    const validatedParams = EmailTemplateParamsSchemas[templateKey].parse(params);
    const templateId = this.config.templateIds[templateKey];

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': this.config.apiKey,
        ...(options?.idempotencyKey ? { 'Idempotency-Key': options.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        sender: { email: this.config.senderEmail, name: this.config.senderName },
        to: [{ email: to }],
        templateId,
        params: validatedParams,
        tags: options?.tags,
        headers: options?.headers,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Brevo template API error (${res.status}): ${text}`);
    }

    const data = (await res.json()) as { messageId?: string };
    return {
      messageId: data.messageId ?? 'brevo_unknown',
      provider: 'brevo',
      accepted: true,
    };
  }
}
