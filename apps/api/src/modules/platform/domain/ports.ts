import type { ReviewTemplateInput } from '@slotly/contracts';

export const PLATFORM_TOKENS = {
  STORE: Symbol('PLATFORM_STORE'),
} as const;

export interface SupportCaseEntity {
  _id: string;
  institutionId: string;
  institutionName: string;
  subject: string;
  description: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  openedBy: string;
  createdAt: Date;
}

export interface SupportAccessGrantEntity {
  _id: string;
  institutionId: string;
  grantedBy: string;
  reason: string;
  durationHours: number;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface IPlatformStore {
  getOverviewStats(): Promise<{
    institutionsCount: number;
    activeUsersCount: number;
    generationsToday: number;
    failedJobsCount: number;
    newestInstitutions: Array<{ _id: string; name: string; plan: string; createdAt: Date }>;
    weeklyGenerations: number[];
  }>;
  listInstitutions(statusFilter?: string, search?: string): Promise<
    Array<{
      _id: string;
      name: string;
      status: string;
      plan: string;
      usersCount: number;
      designerName: string;
      createdAt: Date;
    }>
  >;
  updateInstitutionStatus(institutionId: string, status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'): Promise<void>;
  listInstitutionUserIds(institutionId: string): Promise<string[]>;
  getUsageAndActivity(): Promise<{
    queuedCount: number;
    avgGenerationMs: number;
    failedJobs: Array<{
      _id: string;
      runCode: string;
      projectName: string;
      institutionId: string;
      reason: string;
      finishedAt: Date | null;
    }>;
    recentJobs: Array<{
      _id: string;
      runCode: string;
      projectName: string;
      status: string;
      elapsedMs: number | null;
    }>;
  }>;
  listPlatformAuditLog(search?: string): Promise<
    Array<{
      _id: string;
      actorId: string;
      actorRole: string;
      action: string;
      targetType: string;
      targetId: string;
      metadata?: Record<string, unknown>;
      createdAt: Date;
    }>
  >;
  listTemplates(): Promise<Array<{ _id: string; name: string; visibility: string; reviewStatus: string }>>;
  reviewTemplate(templateId: string, input: ReviewTemplateInput): Promise<void>;
  listSupportCases(): Promise<SupportCaseEntity[]>;
  createSupportCase(doc: SupportCaseEntity): Promise<SupportCaseEntity>;
  createSupportGrant(doc: SupportAccessGrantEntity): Promise<SupportAccessGrantEntity>;
  revokeSupportGrant(institutionId: string, grantId: string, now: Date): Promise<void>;
  listSupportGrants(institutionId?: string): Promise<SupportAccessGrantEntity[]>;
  findGrantById(grantId: string): Promise<SupportAccessGrantEntity | null>;
  inspectInstitutionReadOnly(institutionId: string): Promise<{
    institution: { _id: string; name: string; status: string } | null;
    projects: Array<{ _id: string; name: string; term: string; status: string }>;
  }>;
  exportInstitutionCompliance(institutionId: string): Promise<Record<string, unknown>>;
  anonymiseStudent(institutionId: string, userId: string): Promise<{ ok: boolean }>;
}
