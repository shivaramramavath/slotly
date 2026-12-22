import { z } from 'zod';

export const mailSchema = z.object({
  transport: z.enum(['brevo', 'smtp']).default('smtp'),
  brevoApiKey: z.string().optional(),
  senderName: z.string().min(1).default('Slotly'),
  senderEmail: z.string().email().default('no-reply@slotly.app'),
  webhookToken: z.string().min(8).default('dev-brevo-webhook-token'),
  smtpHost: z.string().min(1).default('127.0.0.1'),
  smtpPort: z.coerce.number().int().min(1).max(65535).default(1025),
  smtpUser: z.string().optional(),
  smtpPass: z.string().optional(),
  smtpSecure: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  templates: z.object({
    verifyEmail: z.coerce.number().int().positive().default(1),
    invitation: z.coerce.number().int().positive().default(2),
    invitationReminder: z.coerce.number().int().positive().default(3),
    resetPassword: z.coerce.number().int().positive().default(4),
    generationFinished: z.coerce.number().int().positive().default(5),
    generationFailed: z.coerce.number().int().positive().default(6),
    accountSuspended: z.coerce.number().int().positive().default(7),
    passwordChanged: z.coerce.number().int().positive().default(8),
  }),
});

export type MailConfig = z.infer<typeof mailSchema>;
