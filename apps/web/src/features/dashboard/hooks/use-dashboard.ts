'use client';

import * as React from 'react';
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
    refetchInterval: (query) => {
      const data = query.state.data;
      return data && data.length > 0 ? 2000 : false;
    },
  });

  const prevActiveCountRef = React.useRef(0);
  React.useEffect(() => {
    const count = activeRunsQuery.data?.length ?? 0;
    if (prevActiveCountRef.current > 0 && count === 0) {
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.summary });
    }
    prevActiveCountRef.current = count;
  }, [activeRunsQuery.data, queryClient]);

  const cancelRunMutation = useMutation({
    mutationFn: ({ projectId, runId }: { projectId: string; runId: string }) =>
      cancelGenerationRun(projectId, runId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.activeRuns });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.summary });
    },
  });

  return {
    me: meQuery.data ?? null,
    progress: wizardQuery.data?.progress ?? null,
    dash: summaryQuery.data ?? null,
    activeRuns: activeRunsQuery.data ?? [],
    isLoading: meQuery.isLoading || summaryQuery.isLoading,
    isSummaryLoading: summaryQuery.isLoading,
    isWizardLoading: wizardQuery.isLoading,
    cancelRun: (projectId: string, runId: string) =>
      cancelRunMutation.mutateAsync({ projectId, runId }),
  };
}
