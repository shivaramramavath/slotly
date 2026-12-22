import type { WorkerConfig } from '@slotly/config';
import type { Db } from 'mongodb';
import nodemailer, { type Transporter } from 'nodemailer';
import type { Logger } from 'pino';
import { PermanentJobError } from '../../common/errors.js';

export interface EmailJobPayload {
  emailLogId: string;
  to: string;
  templateKey: string;
  params: Record<string, unknown>;
  institutionId?: string;
  requestId?: string;
}

export async function handleEmailJob(deps: {
  db: Db;
  cfg: WorkerConfig['mail'];
  payload: EmailJobPayload;
  logger: Logger;
  fetchFn?: typeof fetch;
  transporterOverride?: Transporter;
}): Promise<{ status: 'blocked' | 'sent'; providerMessageId?: string }> {
  const { emailLogId, to, templateKey, params = {} } = deps.payload ?? {};
  if (!emailLogId || !to || !to.includes('@') || !templateKey) {
    throw new PermanentJobError('INVALID_EMAIL_PAYLOAD', 'Missing emailLogId, valid to, or templateKey');
  }
  const emailLogCol = deps.db.collection<{ _id: string; status: string; [k: string]: unknown }>(
    'email_log',
  );

  const suppressed = await deps.db
    .collection<{ reason?: string }>('suppression_list')
    .findOne({ email: to.toLowerCase() });
  if (suppressed) {
    await emailLogCol.updateOne(
      { _id: emailLogId },
      {
        $set: {
          status: 'blocked',
          lastError: `Suppressed (${String(suppressed.reason ?? 'suppressed')})`,
          updatedAt: new Date(),
        },
      },
    );
    return { status: 'blocked' };
  }

  if (deps.cfg.transport === 'brevo' && deps.cfg.brevoApiKey) {
    const doFetch = deps.fetchFn ?? fetch;
    const res = await doFetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': deps.cfg.brevoApiKey,
        'Idempotency-Key': emailLogId,
      },
      body: JSON.stringify({
        sender: { email: deps.cfg.senderEmail, name: deps.cfg.senderName },
        to: [{ email: to }],
        subject: `[Slotly] ${templateKey}`,
        htmlContent: `<p>${templateKey}: ${JSON.stringify(params)}</p>`,
        tags: [`emailLogId:${emailLogId}`],
        headers: { 'X-Slotly-Email-Log-Id': emailLogId },
      }),
    });
    if (!res.ok) {
      throw new Error(`Brevo HTTP ${res.status}`);
    }
    const data = (await res.json()) as { messageId?: string };
    const providerMessageId = data.messageId ?? 'brevo_sent';
    await emailLogCol.updateOne(
      { _id: emailLogId },
      { $set: { status: 'sent', providerMessageId, updatedAt: new Date() } },
    );
    return { status: 'sent', providerMessageId };
  }

  const transporter =
    deps.transporterOverride ??
    nodemailer.createTransport({
      host: deps.cfg.smtpHost,
      port: deps.cfg.smtpPort,
      secure: deps.cfg.smtpSecure,
      ...(deps.cfg.smtpUser && deps.cfg.smtpPass
        ? { auth: { user: deps.cfg.smtpUser, pass: deps.cfg.smtpPass } }
        : {}),
    });

  const info = await transporter.sendMail({
    from: `${deps.cfg.senderName} <${deps.cfg.senderEmail}>`,
    to,
    subject: `[Slotly] ${templateKey}`,
    html: `<p>${templateKey}: ${JSON.stringify(params)}</p>`,
    headers: { 'X-Slotly-Email-Log-Id': emailLogId },
  });
  const providerMessageId = String(info.messageId ?? 'smtp_sent');
  deps.logger.info({ emailLogId, to, templateKey, providerMessageId }, 'Email dispatched via Nodemailer SMTP');
  await emailLogCol.updateOne(
    { _id: emailLogId },
    { $set: { status: 'sent', providerMessageId, updatedAt: new Date() } },
  );
  return { status: 'sent', providerMessageId };
}
