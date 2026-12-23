import nodemailer, { type Transporter } from 'nodemailer';
import type {
  EmailMessage,
  EmailSendResult,
  IEmailProvider,
} from '../../shared/application/interfaces/email-provider.port.js';

export interface NodemailerConfig {
  host: string;
  port: number;
  secure?: boolean;
  user?: string;
  pass?: string;
  senderEmail: string;
  senderName: string;
}

export class NodemailerEmailAdapter implements IEmailProvider {
  private readonly transporter: Transporter;

  constructor(
    private readonly cfg: NodemailerConfig,
    transporterOverride?: Transporter,
  ) {
    this.transporter =
      transporterOverride ??
      nodemailer.createTransport({
        host: cfg.host,
        port: cfg.port,
        secure: cfg.secure ?? false,
        ...(cfg.user && cfg.pass ? { auth: { user: cfg.user, pass: cfg.pass } } : {}),
      });
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const info = await this.transporter.sendMail({
      from: `${this.cfg.senderName} <${this.cfg.senderEmail}>`,
      to: message.to,
      subject: message.subject,
      html: message.html,
      headers: {
        ...(message.idempotencyKey ? { 'X-Slotly-Idempotency-Key': message.idempotencyKey } : {}),
        ...(message.tags?.length ? { 'X-Slotly-Tags': message.tags.join(',') } : {}),
      },
    });

    return {
      messageId: String(info.messageId ?? ''),
      provider: 'smtp',
      accepted: true,
    };
  }
}
