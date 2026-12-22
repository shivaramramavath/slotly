import type { TimetableGridCell } from '@slotly/ops';

export const ANALYTICS_TOKENS = {
  READ_STORE: Symbol('ANALYTICS_READ_STORE'),
} as const;

export interface AnalyticsSnapshotData {
  faculty: Array<{ id: string; name: string; maxPeriods: number; department?: string }>;
  rooms: Array<{ id: string; name: string; number?: string; type?: string; capacity?: number }>;
  subjects: Array<{
    id: string;
    name: string;
    department?: string;
    requiredRoomType?: string;
    periodsPerWeek?: number;
  }>;
  sectionsCount: number;
  blueprintSummary?: {
    unassignedFacultyCount: number;
    missingRoomsNodesCount: number;
    capacityIssueCount: number;
    semesterLabel?: string;
  };
  projects: Array<{
    _id: string;
    name: string;
    term: string;
    academicYear?: string;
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
    status?: string;
    createdAt?: Date;
    publishedAt?: Date;
    publishedByName?: string;
    validationSummary?: { errors: number; warnings: number };
    cells: TimetableGridCell[];
  }>;
  recentAudit: Array<{
    id: string;
    action: string;
    targetType: string;
    actorName?: string;
    targetLabel?: string;
    createdAt: Date;
  }>;
}

export interface IAnalyticsReadStore {
  loadInstitutionData(institutionId: string, termFilter?: 'this' | 'last'): Promise<AnalyticsSnapshotData>;
}
