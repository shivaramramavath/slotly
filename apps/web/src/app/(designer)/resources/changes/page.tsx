'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { useToast } from '@/components/ui/toast';

export default function ResourceChangesPage() {
  const { pushToast } = useToast();

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="TIMETABLES / RESOURCE CHANGES"
          title="Resource changes"
          description="This project uses a snapshot of your resources."
          actions={
            <>
              <Button
                variant="secondary"
                onClick={() => pushToast('Keeping current project snapshot', 'info')}
              >
                Keep Current Snapshot
              </Button>
              <Button
                variant="primary"
                onClick={() => pushToast('Snapshot update queued for Phase 4 projects', 'success')}
              >
                Update Project Snapshot
              </Button>
            </>
          }
        />

        <Card>
          <CardContent className="flex items-center gap-3 p-4 text-sm text-zinc-300">
            <StatusChip tone="info" label="UPDATED" />
            <span>
              Faculty availability has changed in the Resource Library. Projects keep their own
              immutable snapshot until you choose to update.
            </span>
          </CardContent>
        </Card>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <span className="mono-label">REVIEW CHANGES</span>
            </CardHeader>
            <CardContent className="p-5 text-sm text-zinc-400">
              Updating re-checks validation. Locked slots that become invalid are flagged, not
              moved.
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
