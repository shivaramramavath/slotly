'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { InstitutionType } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { Combobox } from '@/shared/ui/combobox';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { useToast } from '@/components/ui/toast';
import { ApiClientError, apiFetch } from '@/shared/api/api-client';
import { LoadingState } from '@/shared/data-states/LoadingState';
import { FormSkeleton } from '@/shared/ui/skeletons';

interface InstSettingsData {
  _id: string;
  name: string;
  shortCode: string;
  type: InstitutionType;
  ownerUserId: string;
  address?: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
}

interface PersonRow {
  id: string;
  userId?: string;
  fullName: string;
  role: string;
  status: string;
}

export function InstitutionSettingsView() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [inst, setInst] = React.useState<InstSettingsData | null>(null);
  const [designers, setDesigners] = React.useState<PersonRow[]>([]);
  const [transferOpen, setTransferOpen] = React.useState(false);
  const [newOwnerId, setNewOwnerId] = React.useState('');
  const [transferConfirm, setTransferConfirm] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  React.useEffect(() => {
    apiFetch<InstSettingsData>('/institution/settings').then(setInst).catch(() => undefined);
    apiFetch<PersonRow[]>('/people?tab=designers')
      .then((list) => setDesigners(list.filter((p) => p.status === 'ACTIVE' && p.userId)))
      .catch(() => undefined);
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!inst) return;
    await apiFetch('/institution/settings', {
      method: 'PATCH',
      body: {
        name: inst.name,
        shortCode: inst.shortCode,
        type: inst.type,
        address: inst.address,
        contactEmail: inst.contactEmail,
        contactPhone: inst.contactPhone,
        website: inst.website,
      },
    });
    pushToast('Institution settings saved', 'success');
  }

  async function handleTransfer() {
    if (!newOwnerId || !transferConfirm) return;
    try {
      await apiFetch('/institution/ownership/transfer', {
        method: 'POST',
        body: { newOwnerUserId: newOwnerId, confirmed: true },
      });
      setTransferOpen(false);
      pushToast('Ownership transferred', 'success');
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Transfer failed', 'error');
    }
  }

  async function handleBackup() {
    const res = await apiFetch<{ jobId: string }>('/institution/backup', { method: 'POST' });
    pushToast(`Backup job queued (${res.jobId})`, 'info');
  }

  async function handleDelete() {
    if (!inst) return;
    try {
      await apiFetch('/institution/delete', {
        method: 'POST',
        body: { confirmName: inst.name },
      });
      setDeleteOpen(false);
      router.push('/account-status?state=deactivated');
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Delete failed', 'error');
    }
  }

  if (!inst) {
    return (
      <div className="min-h-screen">
        <TopNav role="DESIGNER" />
        <main className="mx-auto max-w-4xl px-4 py-8">
          <LoadingState message="Loading institution settings...">
            <FormSkeleton fields={6} />
          </LoadingState>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" institutionName={inst.name} />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="ACCOUNT SETTINGS"
          title="Institution"
          description={`Identity and ownership of ${inst.name}.`}
        />

        <Card>
          <CardHeader>
            <span className="mono-label">INSTITUTION PROFILE</span>
          </CardHeader>
          <CardContent className="p-6">
            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="set-name" label="INSTITUTION NAME">
                  <input
                    id="set-name"
                    value={inst.name}
                    onChange={(e) => setInst({ ...inst, name: e.target.value })}
                    className={inputClassName}
                  />
                </FormField>
                <FormField id="set-code" label="SHORT CODE">
                  <input
                    id="set-code"
                    value={inst.shortCode}
                    onChange={(e) => setInst({ ...inst, shortCode: e.target.value })}
                    className={inputClassName}
                  />
                </FormField>
              </div>
              <FormField id="set-addr" label="ADDRESS">
                <input
                  id="set-addr"
                  value={inst.address ?? ''}
                  onChange={(e) => setInst({ ...inst, address: e.target.value })}
                  className={inputClassName}
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField id="set-email" label="CONTACT EMAIL">
                  <input
                    id="set-email"
                    value={inst.contactEmail ?? ''}
                    onChange={(e) => setInst({ ...inst, contactEmail: e.target.value })}
                    className={inputClassName}
                  />
                </FormField>
                <FormField id="set-phone" label="CONTACT PHONE">
                  <input
                    id="set-phone"
                    value={inst.contactPhone ?? ''}
                    onChange={(e) => setInst({ ...inst, contactPhone: e.target.value })}
                    className={inputClassName}
                  />
                </FormField>
                <FormField id="set-web" label="WEBSITE" optional>
                  <input
                    id="set-web"
                    value={inst.website ?? ''}
                    onChange={(e) => setInst({ ...inst, website: e.target.value })}
                    className={inputClassName}
                  />
                </FormField>
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="primary">
                  Save changes
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <span className="mono-label">INSTITUTION OWNERSHIP</span>
          </CardHeader>
          <CardContent className="space-y-3 p-6">
            <p className="text-sm text-zinc-400">
              The owner can transfer ownership and delete the institution. You can hand ownership to
              another active Designer. You stay a Designer afterwards.
            </p>
            <Button variant="secondary" onClick={() => setTransferOpen(true)}>
              Transfer ownership...
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
            <p className="text-sm text-zinc-400">
              Timetable defaults and academic structure are managed under{' '}
              <span className="text-zinc-100">Setup &rarr; Institution Structure</span>.
            </p>
            <Link href="/setup/structure">
              <Button variant="secondary">Manage Institution Structure &rarr;</Button>
            </Link>
          </CardContent>
        </Card>

        <Card className="border-red-500/30">
          <CardHeader>
            <span className="mono-label text-red-400">DANGER ZONE</span>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
            <div>
              <div className="text-sm font-medium text-zinc-100">Delete institution</div>
              <p className="text-xs text-zinc-400">
                Soft-deletes with a 14-day grace period before permanent purge. Export a backup first.
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => void handleBackup()}>
                Export backup
              </Button>
              <Button variant="danger" onClick={() => setDeleteOpen(true)}>
                Delete institution...
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>

      {transferOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-slotly-surface p-6 space-y-4">
            <h2 className="text-lg font-semibold text-zinc-100">
              Transfer institution ownership
            </h2>
            <FormField id="new-owner" label="NEW OWNER (DESIGNERS ONLY)">
              <Combobox
                aria-label="New owner (designers only)"
                value={newOwnerId}
                onChange={setNewOwnerId}
                placeholder="Select a Designer..."
                searchPlaceholder="Search designers..."
                options={designers
                  .filter(
                    (d): d is typeof d & { userId: string } =>
                      Boolean(d.userId) && d.userId !== inst.ownerUserId,
                  )
                  .map((d) => ({ value: d.userId, label: d.fullName }))}
              />
            </FormField>
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={transferConfirm}
                onChange={(e) => setTransferConfirm(e.target.checked)}
                className="h-4 w-4 accent-yellow-400"
              />
              <span>I understand I will no longer be the institution owner.</span>
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setTransferOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={!newOwnerId || !transferConfirm}
                onClick={() => void handleTransfer()}
              >
                Transfer ownership
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteOpen}
        title={`Delete ${inst.name}?`}
        description="This enters a 14-day soft-delete window and immediately blocks all logins for this institution."
        confirmLabel="Delete institution"
        requireTypedConfirmation={inst.name}
        destructive
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
