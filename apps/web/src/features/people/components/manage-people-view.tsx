'use client';

import * as React from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PeopleTab, Role } from '@slotly/contracts';
import type { ColumnDef } from '@tanstack/react-table';
import { Search } from 'lucide-react';
import { useDebounce } from 'use-debounce';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { PageHeader } from '@/components/ui/page-header';
import { RoleChip } from '@/components/ui/role-chip';
import { StatusChip, type StatusTone } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { useToast } from '@/components/ui/toast';
import { ApiClientError, apiFetch } from '@/shared/api/api-client';
import { DataBoundary } from '@/shared/data-states/DataBoundary';
import { TableSkeleton } from '@/shared/ui/skeletons';
import { TanStackDataTable } from '@/shared/ui/tanstack-table';

interface PersonRow {
  id: string;
  kind: 'membership' | 'invitation';
  userId?: string;
  fullName: string;
  email: string;
  role: Exclude<Role, 'SUPER_ADMIN'>;
  status: string;
  isOwner: boolean;
}

const TABS: Array<{ id: PeopleTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'designers', label: 'Designers' },
  { id: 'faculty', label: 'Faculty' },
  { id: 'students', label: 'Students' },
  { id: 'viewers', label: 'Viewers' },
];

const STATUS_TONE: Record<string, StatusTone> = {
  ACTIVE: 'success',
  INVITED: 'info',
  EXPIRED: 'warning',
  SUSPENDED: 'error',
  REVOKED: 'error',
  DELIVERY_FAILED: 'error',
  INACTIVE: 'neutral',
};

export function ManagePeopleView() {
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = React.useState<PeopleTab>('all');
  const [search, setSearch] = React.useState('');
  const [debouncedSearch] = useDebounce(search, 250);
  const [lastDesignerWarn, setLastDesignerWarn] = React.useState(false);

  // Add person 4-step modal
  const [addOpen, setAddOpen] = React.useState(false);
  const [addStep, setAddStep] = React.useState<1 | 2 | 3 | 4>(1);
  const [inviteRole, setInviteRole] = React.useState<Exclude<Role, 'SUPER_ADMIN'>>('FACULTY');
  const [inviteName, setInviteName] = React.useState('');
  const [inviteEmail, setInviteEmail] = React.useState('');
  const [inviteMessage, setInviteMessage] = React.useState('');

  // Confirm action dialog
  const [confirmAction, setConfirmAction] = React.useState<{
    title: string;
    description: string;
    destructive?: boolean;
    run: () => Promise<void>;
  } | null>(null);

  const peopleQuery = useQuery({
    queryKey: ['people', tab, debouncedSearch.trim()],
    queryFn: () => {
      const qs = new URLSearchParams({ tab });
      if (debouncedSearch.trim()) qs.set('search', debouncedSearch.trim());
      return apiFetch<PersonRow[]>(`/people?${qs.toString()}`);
    },
    placeholderData: keepPreviousData,
  });

  const loadPeople = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['people'] });
  }, [queryClient]);

  async function runGuarded(fn: () => Promise<void>) {
    try {
      await fn();
      loadPeople();
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'LAST_DESIGNER_FORBIDDEN') {
        setLastDesignerWarn(true);
      } else {
        pushToast(err instanceof ApiClientError ? err.message : 'Action failed', 'error');
      }
    }
  }

  async function submitInvite() {
    try {
      await apiFetch('/people/invite', {
        method: 'POST',
        body: {
          role: inviteRole,
          fullName: inviteName,
          email: inviteEmail,
          message: inviteMessage || undefined,
          expiryDays: 7,
        },
      });
      setAddStep(4);
      loadPeople();
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Invite failed', 'error');
    }
  }

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="MANAGE / PEOPLE"
          title="People & invitations"
          description="Manage institution members, invitations, and role access."
          actions={
            <Button
              variant="primary"
              onClick={() => {
                setAddStep(1);
                setInviteName('');
                setInviteEmail('');
                setAddOpen(true);
              }}
            >
              Add person
            </Button>
          }
        />

        {tab === 'students' ? (
          <Card>
            <CardContent className="p-4 text-xs text-zinc-400">
              Note: Sections hold a configured <span className="text-zinc-200">strength</span> used
              by Blueprints; this tab shows enrolled Student accounts. They are not auto-synced.
            </CardContent>
          </Card>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1">
            {TABS.map((t) => (
              <Button
                key={t.id}
                size="sm"
                variant={tab === t.id ? 'primary' : 'secondary'}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </Button>
            ))}
          </div>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or ID..."
              aria-label="Search people"
              className="h-9 w-64 rounded-lg border border-white/15 bg-zinc-950 pl-8 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-yellow-400/60 focus:outline-none"
            />
          </div>
        </div>

        <DataBoundary
          isLoading={peopleQuery.isLoading}
          isFetching={peopleQuery.isFetching}
          loadingLabel="Loading people list..."
          loadingFallback={<TableSkeleton rows={5} columns={4} />}
          error={
            peopleQuery.isError
              ? ((peopleQuery.error as ApiClientError) ?? new Error('Failed to load people'))
              : null
          }
          data={peopleQuery.data ?? []}
          isEmpty={(d) => d.length === 0}
          onRetry={() => void peopleQuery.refetch()}
          emptyFallback={
            <EmptyState
              title="No matching people found"
              description="Invite designers, faculty, students, or viewers to join this institution."
              action={
                <Button
                  variant="primary"
                  onClick={() => {
                    setAddStep(1);
                    setInviteName('');
                    setInviteEmail('');
                    setAddOpen(true);
                  }}
                >
                  Add person
                </Button>
              }
            />
          }
        >
          {(rows) => {
            const columns: ColumnDef<PersonRow, unknown>[] = [
              {
                accessorKey: 'fullName',
                header: 'Person',
                cell: ({ row }) => {
                  const r = row.original;
                  const initials = r.fullName
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() ?? '')
                    .join('');
                  return (
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 font-mono text-[11px] font-medium text-zinc-200"
                      >
                        {initials || '?'}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-medium text-zinc-100">
                          <span className="truncate">{r.fullName}</span>
                          {r.isOwner ? (
                            <span className="rounded-full border border-slotly-yellow/40 bg-slotly-yellow/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-slotly-yellow">
                              Owner
                            </span>
                          ) : null}
                        </div>
                        <div className="truncate text-xs text-zinc-400">{r.email}</div>
                      </div>
                    </div>
                  );
                },
              },
              {
                accessorKey: 'role',
                header: 'Role',
                cell: ({ row }) => <RoleChip role={row.original.role} />,
              },
              {
                accessorKey: 'status',
                header: 'Status',
                cell: ({ row }) => (
                  <StatusChip
                    tone={STATUS_TONE[row.original.status] ?? 'neutral'}
                    icon={
                      row.original.status === 'ACTIVE'
                        ? 'check'
                        : row.original.status === 'INVITED'
                          ? 'dot'
                          : 'alert'
                    }
                    label={row.original.status}
                  />
                ),
              },
              {
                id: 'actions',
                enableSorting: false,
                header: () => <div className="text-right">Actions</div>,
                cell: ({ row }) => {
                  const r = row.original;
                  return (
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {r.kind === 'invitation' ? (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setConfirmAction({
                                title: `Resend invitation to ${r.email}?`,
                                description: 'This generates a fresh 7-day link.',
                                run: async () => {
                                  await apiFetch(`/people/invitations/${r.id}/resend`, {
                                    method: 'POST',
                                  });
                                  pushToast('Invitation resent', 'success');
                                },
                              })
                            }
                          >
                            Resend
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() =>
                              setConfirmAction({
                                title: `Revoke invitation for ${r.email}?`,
                                description: 'The invitation link will stop working immediately.',
                                destructive: true,
                                run: async () => {
                                  await apiFetch(`/people/invitations/${r.id}/revoke`, {
                                    method: 'POST',
                                  });
                                  pushToast('Invitation revoked', 'warning');
                                },
                              })
                            }
                          >
                            Revoke
                          </Button>
                        </>
                      ) : (
                        <>
                          {r.status === 'ACTIVE' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                setConfirmAction({
                                  title: `Suspend access for ${r.fullName}?`,
                                  description:
                                    'They will be signed out and cannot open this institution until reactivated.',
                                  destructive: true,
                                  run: async () => {
                                    await apiFetch(`/people/${r.id}/suspend`, { method: 'POST' });
                                    pushToast('Access suspended', 'warning');
                                  },
                                })
                              }
                            >
                              Suspend
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                void runGuarded(async () => {
                                  await apiFetch(`/people/${r.id}/reactivate`, { method: 'POST' });
                                  pushToast('Access reactivated', 'success');
                                })
                              }
                            >
                              Reactivate
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() =>
                              setConfirmAction({
                                title: `Remove ${r.fullName}?`,
                                description: 'Their membership in this institution will be removed.',
                                destructive: true,
                                run: async () => {
                                  await apiFetch(`/people/${r.id}`, { method: 'DELETE' });
                                  pushToast('Member removed', 'warning');
                                },
                              })
                            }
                          >
                            Remove
                          </Button>
                        </>
                      )}
                    </div>
                  );
                },
              },
            ];
            return <TanStackDataTable data={rows} columns={columns} />;
          }}
        </DataBoundary>
      </main>

      {addOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-slotly-surface p-6 space-y-4">
            <p className="mono-label">ADD PERSON · STEP {addStep} OF 4</p>
            {addStep === 1 && (
              <>
                <h2 className="text-lg font-semibold text-zinc-100">Choose a role</h2>
                <div className="grid grid-cols-2 gap-2">
                  {(['DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER'] as const).map((r) => (
                    <Button
                      key={r}
                      variant={inviteRole === r ? 'primary' : 'secondary'}
                      onClick={() => setInviteRole(r)}
                    >
                      {r}
                    </Button>
                  ))}
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setAddOpen(false)}>
                    Cancel
                  </Button>
                  <Button variant="primary" onClick={() => setAddStep(2)}>
                    Continue
                  </Button>
                </div>
              </>
            )}
            {addStep === 2 && (
              <>
                <h2 className="text-lg font-semibold text-zinc-100">Person details</h2>
                <FormField id="add-name" label="FULL NAME">
                  <input
                    id="add-name"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    className={inputClassName}
                  />
                </FormField>
                <FormField id="add-email" label="EMAIL">
                  <input
                    id="add-email"
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    className={inputClassName}
                  />
                </FormField>
                <FormField id="add-msg" label="NOTE" optional>
                  <input
                    id="add-msg"
                    value={inviteMessage}
                    onChange={(e) => setInviteMessage(e.target.value)}
                    className={inputClassName}
                  />
                </FormField>
                <div className="flex justify-between">
                  <Button variant="secondary" onClick={() => setAddStep(1)}>
                    Back
                  </Button>
                  <Button
                    variant="primary"
                    disabled={!inviteName || !inviteEmail}
                    onClick={() => setAddStep(3)}
                  >
                    Review
                  </Button>
                </div>
              </>
            )}
            {addStep === 3 && (
              <>
                <h2 className="text-lg font-semibold text-zinc-100">Review invitation</h2>
                <div className="space-y-1 rounded-lg border border-white/10 p-3 text-sm text-zinc-300">
                  <div>Name: {inviteName}</div>
                  <div>Email: {inviteEmail}</div>
                  <div>Role: {inviteRole} (locked)</div>
                  <div>Expires in: 7 days</div>
                </div>
                <div className="flex justify-between">
                  <Button variant="secondary" onClick={() => setAddStep(2)}>
                    Back
                  </Button>
                  <Button variant="primary" onClick={() => void submitInvite()}>
                    Send invitation
                  </Button>
                </div>
              </>
            )}
            {addStep === 4 && (
              <>
                <h2 className="text-lg font-semibold text-zinc-100">Invitation sent</h2>
                <p className="text-sm text-zinc-400">
                  We queued an invitation email to {inviteEmail} as {inviteRole}.
                </p>
                <Button variant="primary" className="w-full" onClick={() => setAddOpen(false)}>
                  Done
                </Button>
              </>
            )}
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title ?? ''}
        description={confirmAction?.description ?? ''}
        destructive={confirmAction?.destructive}
        onConfirm={() => {
          const fn = confirmAction?.run;
          setConfirmAction(null);
          if (fn) void runGuarded(fn);
        }}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={lastDesignerWarn}
        title="You cannot remove the last Designer"
        description="This institution needs at least one Designer. Add another Designer first, then change or remove this one."
        confirmLabel="Understood"
        onConfirm={() => setLastDesignerWarn(false)}
        onCancel={() => setLastDesignerWarn(false)}
      />
    </div>
  );
}
