import net from 'node:net';
import type {
  EmailMessage,
  EmailSendResult,
  IEmailProvider,
} from '../../shared/application/interfaces/email-provider.port.js';

export interface SmtpEmailConfig {
  host: string;
  port: number;
  senderEmail: string;
  senderName: string;
}

export class MailpitSmtpAdapter implements IEmailProvider {
  constructor(private readonly cfg: SmtpEmailConfig) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const messageId = `<slotly-${Date.now()}@${this.cfg.host}>`;
    const body = [
      `From: ${this.cfg.senderName} <${this.cfg.senderEmail}>`,
      `To: <${message.to}>`,
      `Subject: ${message.subject}`,
      `Message-ID: ${messageId}`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=utf-8',
      '',
      message.html,
    ].join('\r\n');

    await new Promise<void>((resolve, reject) => {
      const socket = net.createConnection({ host: this.cfg.host, port: this.cfg.port });
      const commands = [
        'EHLO slotly.local',
        `MAIL FROM:<${this.cfg.senderEmail}>`,
        `RCPT TO:<${message.to}>`,
        'DATA',
        `${body}\r\n.`,
        'QUIT',
      ];
      let step = -1;
      let buffer = '';

      socket.on('error', (err) => reject(err));
      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        if (!buffer.endsWith('\n')) return;
        const lines = buffer.trim().split('\r\n');
        const last = lines[lines.length - 1] ?? '';
        if (last.length >= 4 && last[3] === '-') return; // multiline SMTP response
        buffer = '';

        const code = Number(last.slice(0, 3));
        if (code >= 400) {
          socket.destroy();
          reject(new Error(`SMTP error ${last}`));
          return;
        }
        step += 1;
        if (step < commands.length) {
          socket.write(`${commands[step]}\r\n`);
        } else {
          socket.end();
          resolve();
        }
      });
    });

    return {
      messageId,
      provider: 'smtp',
      accepted: true,
    };
  }
}
