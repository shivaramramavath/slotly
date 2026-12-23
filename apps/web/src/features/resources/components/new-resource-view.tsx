'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ResourceKind } from '@slotly/contracts';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TopNav } from '@/components/ui/top-nav';
import { FormSkeleton } from '@/shared/ui/skeletons';
import { FacultyForm } from './faculty-form';
import { RoomForm } from './room-form';
import { SubjectForm } from './subject-form';

function NewResourceInner() {
  const router = useRouter();
  const params = useSearchParams();
  const rawKind = params.get('kind') as ResourceKind | null;
  const kind: ResourceKind =
    rawKind === 'subject' || rawKind === 'room' ? rawKind : 'faculty';

  const [isDirty, setIsDirty] = React.useState(false);
  const [pendingKind, setPendingKind] = React.useState<ResourceKind | null>(null);

  function switchKind(next: ResourceKind) {
    if (next === kind) return;
    if (isDirty) {
      setPendingKind(next);
      return;
    }
    router.push(`/resources/new?kind=${next}`);
  }

  return (
    <>
      {kind === 'faculty' ? (
        <FacultyForm
          onKindChange={switchKind}
          onDirtyChange={setIsDirty}
          onSuccess={() => router.push('/resources?kind=faculty')}
          onCancel={() => router.push('/resources?kind=faculty')}
        />
      ) : kind === 'subject' ? (
        <SubjectForm
          onKindChange={switchKind}
          onDirtyChange={setIsDirty}
          onSuccess={() => router.push('/resources?kind=subject')}
          onCancel={() => router.push('/resources?kind=subject')}
        />
      ) : (
        <RoomForm
          onKindChange={switchKind}
          onDirtyChange={setIsDirty}
          onSuccess={() => router.push('/resources?kind=room')}
          onCancel={() => router.push('/resources?kind=room')}
        />
      )}

      <ConfirmDialog
        open={pendingKind !== null}
        title="Switch resource type?"
        description="You have unsaved changes on this form. Switching tabs will discard your unsaved input."
        confirmLabel="Discard & switch"
        onCancel={() => setPendingKind(null)}
        onConfirm={() => {
          const next = pendingKind;
          setPendingKind(null);
          setIsDirty(false);
          if (next) router.push(`/resources/new?kind=${next}`);
        }}
      />
    </>
  );
}

export function NewResourceView() {
  return (
    <div className="min-h-screen">
      <TopNav role="DESIGNER" />
      <React.Suspense
        fallback={
          <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
            <FormSkeleton fields={8} />
          </main>
        }
      >
        <NewResourceInner />
      </React.Suspense>
    </div>
  );
}
