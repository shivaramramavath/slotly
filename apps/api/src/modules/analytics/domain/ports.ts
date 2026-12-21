import type { TimetableGridCell } from '@slotly/ops';

export const ANALYTICS_TOKENS = {
  READ_STORE: Symbol('ANALYTICS_READ_STORE'),
} as const;

export interface AnalyticsSnapshotData {
  faculty: Array<{ id: string; name: string; maxPeriods: number }>;
  rooms: Array<{ id: string; name: string }>;
  subjects: Array<{ id: string; name: string }>;
  sectionsCount: number;
  projects: Array<{
    _id: string;
    name: string;
    term: string;
    status: string;
    readinessPercent: number;
    blueprintId: string;
    updatedAt: Date;
  }>;
  latestCells: TimetableGridCell[];
  publishedVersions: Array<{
    _id: string;
    projectId: string;
    label: string;
    versionNumber: number;
    publishedAt?: Date;
    publishedByName?: string;
    validationSummary?: { errors: number; warnings: number };
    cells: TimetableGridCell[];
  }>;
  recentAudit: Array<{
    id: string;
    action: string;
    targetType: string;
    createdAt: Date;
  }>;
}

export interface IAnalyticsReadStore {
  loadInstitutionData(institutionId: string, termFilter?: 'this' | 'last'): Promise<AnalyticsSnapshotData>;
}
