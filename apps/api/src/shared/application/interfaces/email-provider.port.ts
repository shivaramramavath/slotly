export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text?: string;
  tags?: string[];
  idempotencyKey?: string;
}

export interface EmailSendResult {
  messageId: string;
  provider: 'fake' | 'brevo' | 'smtp';
  accepted: boolean;
}

export interface IEmailProvider {
  send(message: EmailMessage): Promise<EmailSendResult>;
}
