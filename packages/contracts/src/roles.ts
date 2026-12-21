import { z } from 'zod';

export const RoleSchema = z.enum([
  'SUPER_ADMIN',
  'DESIGNER',
  'FACULTY',
  'STUDENT',
  'VIEWER',
]);
export type Role = z.infer<typeof RoleSchema>;

export const MembershipStatusSchema = z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']);
export type MembershipStatus = z.infer<typeof MembershipStatusSchema>;

export const AccountStatusSchema = z.enum([
  'UNVERIFIED',
  'ACTIVE',
  'SUSPENDED',
  'DEACTIVATED',
]);
export type AccountStatus = z.infer<typeof AccountStatusSchema>;

export const InvitationStatusSchema = z.enum([
  'PENDING',
  'ACCEPTED',
  'EXPIRED',
  'REVOKED',
]);
export type InvitationStatus = z.infer<typeof InvitationStatusSchema>;

export const ProjectStatusSchema = z.enum([
  'DRAFT',
  'IN_PROGRESS',
  'READY_TO_PUBLISH',
  'PUBLISHED',
  'ARCHIVED',
]);
export type ProjectStatus = z.infer<typeof ProjectStatusSchema>;

export const VersionStatusSchema = z.enum([
  'DRAFT',
  'VALIDATED',
  'PUBLISHED',
  'ARCHIVED',
]);
export type VersionStatus = z.infer<typeof VersionStatusSchema>;
