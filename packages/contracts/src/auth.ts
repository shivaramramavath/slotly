import { z } from 'zod';
import {
  AccountStatusSchema,
  InvitationStatusSchema,
  MembershipStatusSchema,
  RoleSchema,
} from './roles.js';

export const PasswordRuleSchema = z
  .string()
  .min(8, 'At least 8 characters')
  .regex(/\d/, 'Includes a number');

export const SignUpRequestSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    institutionName: z.string().trim().min(2).max(160),
    email: z.string().trim().email().toLowerCase(),
    password: PasswordRuleSchema,
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must agree to the terms and privacy policy' }),
    }),
  })
  .strict();
export type SignUpRequest = z.infer<typeof SignUpRequestSchema>;

export const LoginRequestSchema = z
  .object({
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(1),
    totpCode: z.string().trim().length(6).optional(),
    rememberMe: z.boolean().optional().default(true),
  })
  .strict();
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const GoogleAuthRequestSchema = z.object({
  idToken: z.string().min(1),
  institutionName: z.string().trim().min(2).max(160).optional(),
  acceptTerms: z.boolean().optional(),
});
export type GoogleAuthRequest = z.infer<typeof GoogleAuthRequestSchema>;

export const GoogleSignupCompleteSchema = z
  .object({
    pendingToken: z.string().min(16),
    institutionName: z.string().trim().min(2).max(160),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must agree to the terms and privacy policy' }),
    }),
  })
  .strict();
export type GoogleSignupCompleteRequest = z.infer<typeof GoogleSignupCompleteSchema>;

export const VerifyEmailRequestSchema = z.object({
  token: z.string().min(16),
});
export type VerifyEmailRequest = z.infer<typeof VerifyEmailRequestSchema>;

export const ChangePendingEmailRequestSchema = z.object({
  newEmail: z.string().trim().email().toLowerCase(),
});
export type ChangePendingEmailRequest = z.infer<typeof ChangePendingEmailRequestSchema>;

export const ForgotPasswordRequestSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
});
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;

export const ResetPasswordRequestSchema = z
  .object({
    token: z.string().min(16),
    newPassword: PasswordRuleSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords match',
    path: ['confirmPassword'],
  });
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;

export const SwitchInstitutionRequestSchema = z.object({
  institutionId: z.string().min(1),
});
export type SwitchInstitutionRequest = z.infer<typeof SwitchInstitutionRequestSchema>;

export const InvitationInspectStateSchema = z.enum([
  'valid',
  'expired',
  'revoked',
  'accepted',
  'invalid',
  'email_mismatch',
]);
export type InvitationInspectState = z.infer<typeof InvitationInspectStateSchema>;

export const AcceptInvitationRequestSchema = z.object({
  token: z.string().min(16),
  fullName: z.string().trim().min(2).max(120),
  password: PasswordRuleSchema.optional(),
  googleIdToken: z.string().min(1).optional(),
});
export type AcceptInvitationRequest = z.infer<typeof AcceptInvitationRequestSchema>;

export const MembershipSummarySchema = z.object({
  membershipId: z.string(),
  institutionId: z.string(),
  institutionName: z.string(),
  institutionShortCode: z.string(),
  institutionStatus: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']),
  role: RoleSchema,
  isOwner: z.boolean(),
  status: z.enum(['INVITED', 'ACTIVE', 'SUSPENDED', 'INACTIVE']),
});
export type MembershipSummary = z.infer<typeof MembershipSummarySchema>;

export const MeResponseSchema = z.object({
  user: z.object({
    id: z.string(),
    fullName: z.string(),
    email: z.string().email(),
    accountStatus: AccountStatusSchema,
    platformRole: z.literal('SUPER_ADMIN').nullable(),
    emailVerifiedAt: z.string().datetime().nullable(),
    twoFactorEnabled: z.boolean(),
    googleLinked: z.boolean(),
    locale: z.string(),
    timezone: z.string(),
  }),
  activeInstitutionId: z.string().nullable(),
  activeRole: RoleSchema.nullable(),
  memberships: z.array(MembershipSummarySchema),
  sessionExpiresAt: z.string().datetime().optional(),
  accessExpiresInSeconds: z.number().int().positive().optional(),
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const UpdateProfileRequestSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  locale: z.string().min(2).max(16).optional(),
  timezone: z.string().min(2).max(64).optional(),
});
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequestSchema>;

export const ChangePasswordRequestSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: PasswordRuleSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords must match',
    path: ['confirmPassword'],
  });
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

export const NotificationEventKeySchema = z.enum([
  'generationFinished',
  'generationFailed',
  'timetablePublished',
  'availabilityRequestUpdated',
  'invitationAccepted',
  'securityAlert',
]);
export type NotificationEventKey = z.infer<typeof NotificationEventKeySchema>;

export const NotificationPreferencesSchema = z.object({
  frequency: z.enum(['instant', 'daily', 'weekly']),
  events: z.record(
    NotificationEventKeySchema,
    z.object({
      inApp: z.boolean(),
      email: z.boolean(),
    }),
  ),
});
export type NotificationPreferences = z.infer<typeof NotificationPreferencesSchema>;

export { InvitationStatusSchema, MembershipStatusSchema };
