import type {
  EmailMessage,
  EmailSendResult,
  IEmailProvider,
} from '../../shared/application/interfaces/email-provider.port.js';

export interface BrevoEmailConfig {
  apiKey: string;
  senderEmail: string;
  senderName: string;
}

export class BrevoEmailAdapter implements IEmailProvider {
  constructor(private readonly cfg: BrevoEmailConfig) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    if (!this.cfg.apiKey) {
      throw new Error('BREVO_API_KEY is not configured');
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'api-key': this.cfg.apiKey,
    };
    if (message.idempotencyKey) {
      headers['Idempotency-Key'] = message.idempotencyKey;
    }

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        sender: { email: this.cfg.senderEmail, name: this.cfg.senderName },
        to: [{ email: message.to }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
        tags: message.tags,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Brevo send failed (${res.status}): ${errBody}`);
    }

    const body = (await res.json().catch(() => ({}))) as { messageId?: string };
    return {
      messageId: body.messageId ?? `brevo_${Date.now()}`,
      provider: 'brevo',
      accepted: true,
    };
  }
}
