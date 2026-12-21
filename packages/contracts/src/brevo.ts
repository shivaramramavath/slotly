import { z } from 'zod';

export const EmailTemplateKeySchema = z.enum([
  'verifyEmail',
  'invitation',
  'invitationReminder',
  'resetPassword',
  'generationFinished',
  'generationFailed',
  'accountSuspended',
  'passwordChanged',
]);
export type EmailTemplateKey = z.infer<typeof EmailTemplateKeySchema>;

export const EmailTemplateParamsSchemas = {
  verifyEmail: z.object({
    fullName: z.string(),
    verifyUrl: z.string().url(),
    expiresHours: z.number().int().positive(),
  }),
  invitation: z.object({
    institutionName: z.string(),
    invitedByName: z.string(),
    roleLabel: z.string(),
    acceptUrl: z.string().url(),
    expiresDays: z.number().int().positive(),
  }),
  invitationReminder: z.object({
    institutionName: z.string(),
    acceptUrl: z.string().url(),
    daysLeft: z.number().int().nonnegative(),
  }),
  resetPassword: z.object({
    fullName: z.string(),
    resetUrl: z.string().url(),
    expiresMinutes: z.number().int().positive(),
  }),
  generationFinished: z.object({
    projectName: z.string(),
    alternativesCount: z.number().int().nonnegative(),
    openUrl: z.string().url(),
  }),
  generationFailed: z.object({
    projectName: z.string(),
    reason: z.string(),
    openUrl: z.string().url(),
  }),
  accountSuspended: z.object({
    fullName: z.string(),
    institutionName: z.string().optional(),
    reason: z.string(),
  }),
  passwordChanged: z.object({
    fullName: z.string(),
    changedAtIso: z.string(),
  }),
} as const;

export const BrevoWebhookEventSchema = z.object({
  event: z.enum([
    'delivered',
    'soft_bounce',
    'hard_bounce',
    'blocked',
    'invalid_email',
    'spam',
    'unsubscribed',
  ]),
  email: z.string().email(),
  'message-id': z.string().optional(),
  ts_event: z.number().int().positive(),
  tags: z.array(z.string()).optional(),
  headers: z.record(z.string()).optional(),
});
export type BrevoWebhookEvent = z.infer<typeof BrevoWebhookEventSchema>;
