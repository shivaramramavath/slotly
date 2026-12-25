'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { ApiClientError } from '@/shared/api/api-client';
import { DataBoundary } from '@/shared/data-states/DataBoundary';
import { notifyError, notifySuccess } from '@/shared/ui/sonner-toast';
import {
  decideResourceChange,
  fetchResourceChanges,
  resourcesQueryKeys,
} from '@/features/resources/api/resources.api';

export default function ResourceChangesPage() {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const changesQuery = useQuery({
    queryKey: resourcesQueryKeys.changes,
    queryFn: fetchResourceChanges,
  });

  async function handleDecision(projectId: string, decision: 'keep' | 'update') {
    setBusyId(projectId);
    try {
      await decideResourceChange(projectId, decision);
      notifySuccess(
        decision === 'update'
          ? 'Project snapshot updated from Resource Library'
          : 'Keeping existing project snapshot',
      );
      void queryClient.invalidateQueries({ queryKey: resourcesQueryKeys.changes });
    } catch (err) {
      notifyError(
        err instanceof ApiClientError ? err.message : 'Unable to apply snapshot decision',
        err instanceof ApiClientError ? err.requestId : undefined,
      );
    } finally {
      setBusyId(null);
    }
  }

  const items = changesQuery.data ?? [];
  const errObj = changesQuery.error as ApiClientError | undefined;

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="TIMETABLES / RESOURCE CHANGES"
          title="Resource changes"
          description="Draft projects keep an immutable snapshot of your resources until you choose to update."
        />

        <DataBoundary
          isLoading={changesQuery.isLoading}
          error={changesQuery.isError ? (errObj ?? new Error('Failed to load resource changes')) : null}
          data={items}
          isEmpty={(d) => d.length === 0}
          onRetry={() => void changesQuery.refetch()}
          emptyFallback={
            <EmptyState
              title="All project snapshots are up to date"
              description="When you update availability or resource requirements in the library, affected draft projects will appear here."
            />
          }
        >
          {(rows) => (
            <div className="space-y-4">
              {rows.map((item) => (
                <Card key={item.projectId}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-zinc-100">{item.projectName}</span>
                        <StatusChip tone="info" label="UPDATED" />
                      </div>
                      <p className="text-sm text-zinc-400">{item.reason}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        disabled={busyId === item.projectId}
                        onClick={() => void handleDecision(item.projectId, 'keep')}
                      >
                        Keep Current Snapshot
                      </Button>
                      <Button
                        variant="primary"
                        disabled={busyId === item.projectId}
                        onClick={() => void handleDecision(item.projectId, 'update')}
                      >
                        Update Project Snapshot
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </DataBoundary>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <span className="mono-label">REVIEW CHANGES</span>
            </CardHeader>
            <CardContent className="p-5 text-sm text-zinc-400">
              Updating re-checks validation. Locked slots that become invalid are flagged, not moved.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <span className="mono-label">AFFECTED</span>
            </CardHeader>
            <CardContent className="p-5 text-sm text-zinc-400">
              Draft projects can update; published timetables never change.
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
