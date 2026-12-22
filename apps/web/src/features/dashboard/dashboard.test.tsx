import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DashboardHeader } from './components/dashboard-header/DashboardHeader';
import { GenerationStatusPanel } from './components/generation-status/GenerationStatusPanel';
import { ProjectOverviewCard } from './components/project-overview/ProjectOverviewCard';
import { QuickActionsBar } from './components/quick-actions/QuickActionsBar';
import { RecentActivityCard } from './components/recent-activity/RecentActivityCard';
import { RecentTimetablesCard } from './components/recent-timetables/RecentTimetablesCard';
import { SchedulingHealthCard } from './components/scheduling-health/SchedulingHealthCard';
import { SetupChecklistCard } from './components/setup-checklist/SetupChecklistCard';
import { StatisticsGrid } from './components/statistics-grid/StatisticsGrid';

describe('Dashboard redesigned components', () => {
  it('renders DashboardHeader, QuickActionsBar, and StatisticsGrid', () => {
    const headerHtml = renderToStaticMarkup(
      <DashboardHeader
        firstName="Priya"
        institutionName="Aditya Institute"
        currentProject={{
          _id: 'p1',
          name: 'Autumn 2026',
          status: 'IN_PROGRESS',
          readinessPercent: 82,
        }}
      />,
    );
    expect(headerHtml).toContain('Priya');
    expect(headerHtml).toContain('Aditya Institute');
    expect(headerHtml).toContain('82%');

    const statsHtml = renderToStaticMarkup(
      <StatisticsGrid
        counts={{ faculty: 12, subjects: 24, rooms: 10, sections: 6 }}
        subjectDistribution={{ byDepartment: [], theoryCount: 18, labCount: 6, totalWeeklyHours: 72 }}
        loading={false}
      />,
    );
    expect(statsHtml).toContain('TOTAL FACULTY');
    expect(statsHtml).toContain('18 theory · 6 lab');

    const actionsHtml = renderToStaticMarkup(<QuickActionsBar currentProjectId="p1" />);
    expect(actionsHtml).toContain('Create project');
    expect(actionsHtml).toContain('Open blueprint');
  });

  it('renders GenerationStatusPanel only when runs are active', () => {
    const emptyHtml = renderToStaticMarkup(
      <GenerationStatusPanel runs={[]} onCancel={vi.fn()} />,
    );
    expect(emptyHtml).toBe('');

    const activeHtml = renderToStaticMarkup(
      <GenerationStatusPanel
        runs={[
          {
            _id: 'run1',
            projectId: 'p1',
            projectName: 'Autumn 2026',
            status: 'Running',
            overallProgress: 45,
            stages: [{ index: 1, name: 'Generating candidates', status: 'RUNNING' }],
          },
        ]}
        onCancel={vi.fn()}
      />,
    );
    expect(activeHtml).toContain('Generating Autumn 2026');
    expect(activeHtml).toContain('Generating candidates');
    expect(activeHtml).toContain('45%');
  });

  it('renders ProjectOverviewCard, SetupChecklistCard, SchedulingHealthCard, RecentActivityCard, and RecentTimetablesCard', () => {
    const projHtml = renderToStaticMarkup(
      <ProjectOverviewCard
        project={{
          _id: 'p1',
          name: 'Autumn 2026',
          academicYear: '2026-27',
          semester: '5th Semester',
          status: 'READY_TO_PUBLISH',
          readinessPercent: 100,
        }}
        institutionName="Aditya Institute"
        loading={false}
      />,
    );
    expect(projHtml).toContain('Autumn 2026');
    expect(projHtml).toContain('Open blueprint');

    const checklistHtml = renderToStaticMarkup(
      <SetupChecklistCard
        progress={{
          profile: 'DONE',
          structure: 'DONE',
          resources: 'IN_PROGRESS',
          firstProject: 'NOT_STARTED',
          completedAt: null,
          dismissed: false,
        }}
        dash={null}
        loading={false}
      />,
    );
    expect(checklistHtml).toContain('2/4 · 50%');

    const healthHtml = renderToStaticMarkup(
      <SchedulingHealthCard
        issues={[
          {
            id: 'i1',
            severity: 'critical',
            title: '2 subject(s) missing faculty',
            detail: 'Assign qualified faculty.',
            href: '/projects/p1/canvas',
          },
        ]}
        facultyWorkload={[]}
        loading={false}
      />,
    );
    expect(healthHtml).toContain('2 subject(s) missing faculty');

    const activityHtml = renderToStaticMarkup(<RecentActivityCard items={[]} loading={false} />);
    expect(activityHtml).toContain('No recent configuration or publish events recorded yet.');

    const ttHtml = renderToStaticMarkup(<RecentTimetablesCard timetables={[]} loading={false} />);
    expect(ttHtml).toContain('No timetable versions generated yet.');
  });
});
