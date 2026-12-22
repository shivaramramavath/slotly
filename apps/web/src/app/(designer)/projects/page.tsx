import * as React from 'react';
import {
  ProjectsListClient,
  type ProjectRow,
} from '@/features/projects/components/ProjectsListClient';
import { serverApiFetch } from '@/shared/api/server-fetch';
import { CardSkeleton } from '@/shared/ui/skeletons';

export const dynamic = 'force-dynamic';

async function ProjectsHydrated() {
  const projects = (await serverApiFetch<ProjectRow[]>('/projects')) ?? [];
  return <ProjectsListClient initialProjects={projects} />;
}

export default function ProjectsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-6">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      }
    >
      <ProjectsHydrated />
    </React.Suspense>
  );
}
