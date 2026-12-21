'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  cancelGenerationRun,
  dashboardKeys,
  fetchActiveGenerationRuns,
  fetchDashboardSummary,
  fetchMe,
  fetchSetupWizard,
} from '../api/dashboard.api';

export function useDashboard() {
  const queryClient = useQueryClient();

  const meQuery = useQuery({
    queryKey: dashboardKeys.me,
    queryFn: fetchMe,
  });

  const wizardQuery = useQuery({
    queryKey: dashboardKeys.wizard,
    queryFn: fetchSetupWizard,
  });

  const summaryQuery = useQuery({
    queryKey: dashboardKeys.summary,
    queryFn: fetchDashboardSummary,
  });

  const activeRunsQuery = useQuery({
    queryKey: dashboardKeys.activeRuns,
    queryFn: fetchActiveGenerationRuns,
  });

  const cancelRunMutation = useMutation({
    mutationFn: ({ projectId, runId }: { projectId: string; runId: string }) =>
      cancelGenerationRun(projectId, runId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.activeRuns });
    },
  });

  return {
    me: meQuery.data ?? null,
    progress: wizardQuery.data?.progress ?? null,
    dash: summaryQuery.data ?? null,
    activeRuns: activeRunsQuery.data ?? [],
    isLoading: meQuery.isLoading || summaryQuery.isLoading,
    cancelRun: (projectId: string, runId: string) =>
      cancelRunMutation.mutateAsync({ projectId, runId }),
  };
}
