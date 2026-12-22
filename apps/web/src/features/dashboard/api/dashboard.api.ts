import type { MeResponse, SetupProgress } from '@slotly/contracts';
import { apiFetch } from '@/lib/api-client';

export interface DashboardDto {
  counts: { faculty: number; subjects: number; rooms: number; sections: number };
  currentProject: {
    _id: string;
    name: string;
    status: string;
    readinessPercent: number;
  } | null;
  recentActivity: Array<{ id: string; action: string; targetType: string; createdAt: string }>;
  facultyWorkload: Array<{ id: string; name: string; load: number; max: number; percent: number }>;
}

export interface ActiveGenerationRunDto {
  _id: string;
  projectId: string;
  projectName: string;
  status?: string;
  overallProgress: number;
  stages?: Array<{ index: number; name: string; status: string }>;
}

export const dashboardKeys = {
  all: ['dashboard'] as const,
  me: ['auth', 'me'] as const,
  wizard: ['setup', 'wizard'] as const,
  summary: ['dashboard', 'summary'] as const,
  activeRuns: ['dashboard', 'active-runs'] as const,
};

export function fetchMe(): Promise<MeResponse> {
  return apiFetch<MeResponse>('/me');
}

export function fetchSetupWizard(): Promise<{ progress: SetupProgress }> {
  return apiFetch<{ progress: SetupProgress }>('/setup/wizard');
}

export function fetchDashboardSummary(): Promise<DashboardDto> {
  return apiFetch<DashboardDto>('/analytics/dashboard');
}

export function fetchActiveGenerationRuns(): Promise<ActiveGenerationRunDto[]> {
  return apiFetch<ActiveGenerationRunDto[]>('/generation-runs/active');
}

export function cancelGenerationRun(projectId: string, runId: string): Promise<void> {
  return apiFetch<void>(`/projects/${projectId}/generation-runs/${runId}/cancel`, {
    method: 'POST',
  });
}
