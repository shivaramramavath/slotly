'use client';

import * as React from 'react';
import { TopNav } from '@/components/ui/top-nav';
import { useDashboard } from '../hooks/use-dashboard';
import { DashboardHeader } from './dashboard-header/DashboardHeader';
import { GenerationStatusPanel } from './generation-status/GenerationStatusPanel';
import { ProjectOverviewCard } from './project-overview/ProjectOverviewCard';
import { QuickActionsBar } from './quick-actions/QuickActionsBar';
import { RecentActivityCard } from './recent-activity/RecentActivityCard';
import { RecentTimetablesCard } from './recent-timetables/RecentTimetablesCard';
import { ResourceUtilizationSection } from './resource-utilization/ResourceUtilizationSection';
import { SchedulingHealthCard } from './scheduling-health/SchedulingHealthCard';
import { SetupChecklistCard } from './setup-checklist/SetupChecklistCard';
import { StatisticsGrid } from './statistics-grid/StatisticsGrid';

export function DashboardView() {
  const {
    me,
    progress,
    dash,
    activeRuns,
    isSummaryLoading,
    isWizardLoading,
    cancelRun,
  } = useDashboard();

  const activeInst = me?.memberships.find((m) => m.institutionId === me.activeInstitutionId);
  const firstName = me?.user.fullName ? me.user.fullName.split(' ')[0] ?? '' : '';
  const institutionName = activeInst?.institutionName ?? '';

  return (
    <div className="min-h-screen bg-slotly-bg pb-16 text-slotly-textPrimary">
      <TopNav
        role={me?.activeRole ?? 'DESIGNER'}
        userName={me?.user.fullName ?? ''}
        institutionName={institutionName}
        me={me}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6">
        <DashboardHeader
          firstName={firstName}
          institutionName={institutionName}
          currentProject={dash?.currentProject ?? null}
        />

        <GenerationStatusPanel runs={activeRuns} onCancel={cancelRun} />

        <QuickActionsBar currentProjectId={dash?.currentProject?._id} />

        <StatisticsGrid
          counts={dash?.counts ?? null}
          subjectDistribution={dash?.subjectDistribution}
          loading={isSummaryLoading}
        />

        <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
          <div className="space-y-6">
            <ProjectOverviewCard
              project={dash?.currentProject ?? null}
              institutionName={institutionName}
              loading={isSummaryLoading}
            />

            <ResourceUtilizationSection
              facultyWorkload={dash?.facultyWorkload ?? []}
              roomUtilisation={dash?.roomUtilisation ?? []}
              subjectDistribution={dash?.subjectDistribution}
              loading={isSummaryLoading}
            />

            <RecentTimetablesCard
              timetables={dash?.recentTimetables ?? []}
              loading={isSummaryLoading}
            />
          </div>

          <div className="space-y-6">
            <SetupChecklistCard
              progress={progress}
              dash={dash}
              loading={isWizardLoading && isSummaryLoading}
            />

            <SchedulingHealthCard
              issues={dash?.schedulingHealth ?? []}
              facultyWorkload={dash?.facultyWorkload ?? []}
              loading={isSummaryLoading}
            />

            <RecentActivityCard
              items={dash?.recentActivity ?? []}
              loading={isSummaryLoading}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
