'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ResourceKind, RoomType, SubjectType } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { ApiClientError } from '@/lib/api-client';
import { DataBoundary } from '@/shared/data-states/DataBoundary';
import { DetailHeaderSkeleton } from '@/shared/ui/skeletons';
import { notifyError, notifySuccess, notifyWarning } from '@/shared/ui/sonner-toast';
import {
  archiveResource,
  duplicateSubject,
  fetchResourceById,
  fetchResourceUsage,
  hardDeleteResource,
  resourcesQueryKeys,
  restoreResource,
  updateFaculty,
  updateRoom,
  updateSubject,
  type ResourceRowDto,
} from '../api/resources.api';

export function ResourceDetailView() {
  const params = useParams<{ kind: ResourceKind; id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();

  const detailQuery = useQuery({
    queryKey: resourcesQueryKeys.detail(params.kind, params.id),
    queryFn: () => fetchResourceById(params.kind, params.id),
  });

  const usageQuery = useQuery({
    queryKey: resourcesQueryKeys.usage(params.kind, params.id),
    queryFn: () => fetchResourceUsage(params.kind, params.id),
  });

  const [editing, setEditing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [restoreOpen, setRestoreOpen] = React.useState(false);

  // Editable fields
  const [name, setName] = React.useState('');
  const [department, setDepartment] = React.useState('');
  const [designation, setDesignation] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [maxPeriods, setMaxPeriods] = React.useState(20);
  const [minPeriods, setMinPeriods] = React.useState(0);
  const [periodsPerWeek, setPeriodsPerWeek] = React.useState(4);
  const [consecutivePeriods, setConsecutivePeriods] = React.useState(1);
  const [sessionsPerWeek, setSessionsPerWeek] = React.useState(4);
  const [subType, setSubType] = React.useState<SubjectType>('theory');
  const [roomType, setRoomType] = React.useState<RoomType>('classroom');
  const [capacity, setCapacity] = React.useState(60);

  React.useEffect(() => {
    const item = detailQuery.data;
    if (!item) return;
    setName(item.name ?? '');
    setDepartment(item.department ?? item.ownerDepartment ?? '');
    setDesignation(item.designation ?? '');
    setEmail(item.email ?? '');
    setMaxPeriods(item.workload?.maxPeriods ?? 20);
    setMinPeriods(item.workload?.minPeriods ?? 0);
    setPeriodsPerWeek(item.periodsPerWeek ?? 4);
    setConsecutivePeriods(item.consecutivePeriods ?? 1);
    setSessionsPerWeek(item.sessionsPerWeek ?? 4);
    if (item.type && params.kind === 'subject') setSubType(item.type as SubjectType);
    if (item.type && params.kind === 'room') setRoomType(item.type as RoomType);
    setCapacity(item.capacity ?? 60);
  }, [detailQuery.data, params.kind]);

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    const item = detailQuery.data;
    if (!item) return;
    setSaving(true);
    try {
      let updated: ResourceRowDto;
      if (params.kind === 'faculty') {
        updated = await updateFaculty(item._id, {
          name,
          department,
          designation,
          email,
          workload: { minPeriods, maxPeriods },
          expectedV: item.v,
        });
      } else if (params.kind === 'subject') {
        updated = await updateSubject(item._id, {
          name,
          department,
          type: subType,
          periodsPerWeek,
          consecutivePeriods,
          sessionsPerWeek,
          expectedV: item.v,
        });
      } else {
        const res = await updateRoom(item._id, {
          name,
          ownerDepartment: department,
          type: roomType,
          capacity,
          expectedV: item.v,
        });
        updated = res.room;
        res.warnings.forEach((w) => notifyWarning(w));
      }
      queryClient.setQueryData(resourcesQueryKeys.detail(params.kind, params.id), updated);
      void queryClient.invalidateQueries({ queryKey: resourcesQueryKeys.all });
      setEditing(false);
      notifySuccess('Resource updated');
    } catch (err) {
      notifyError(
        err instanceof ApiClientError ? err.message : 'Unable to save changes',
        err instanceof ApiClientError ? err.requestId : undefined,
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive() {
    if (!detailQuery.data) return;
    try {
      const updated = await archiveResource(params.kind, detailQuery.data._id);
      queryClient.setQueryData(resourcesQueryKeys.detail(params.kind, params.id), updated);
      void queryClient.invalidateQueries({ queryKey: resourcesQueryKeys.all });
      setArchiveOpen(false);
      notifyWarning('Resource archived (drafts flagged, published unchanged)');
    } catch (err) {
      notifyError(err instanceof ApiClientError ? err.message : 'Archive failed');
    }
  }

  async function handleRestore() {
    if (!detailQuery.data) return;
    try {
      const updated = await restoreResource(params.kind, detailQuery.data._id);
      queryClient.setQueryData(resourcesQueryKeys.detail(params.kind, params.id), updated);
      void queryClient.invalidateQueries({ queryKey: resourcesQueryKeys.all });
      setRestoreOpen(false);
      notifySuccess('Resource restored');
    } catch (err) {
      notifyError(err instanceof ApiClientError ? err.message : 'Restore failed');
    }
  }

  async function handleDuplicate() {
    if (!detailQuery.data) return;
    try {
      const copy = await duplicateSubject(detailQuery.data._id);
      notifySuccess(`Duplicated as ${copy.code}`);
      router.push(`/resources/subject/${copy._id}`);
    } catch (err) {
      notifyError(err instanceof ApiClientError ? err.message : 'Duplicate failed');
    }
  }

  async function handleDelete() {
    if (!detailQuery.data) return;
    try {
      await hardDeleteResource(params.kind, detailQuery.data._id);
      void queryClient.invalidateQueries({ queryKey: resourcesQueryKeys.all });
      notifyWarning('Resource permanently deleted');
      router.push('/resources');
    } catch (err) {
      notifyError(
        err instanceof ApiClientError ? err.message : 'Cannot delete',
        err instanceof ApiClientError ? err.requestId : undefined,
      );
    }
  }

  const currentItem = detailQuery.data;
  const usage = usageQuery.data ?? { current: [], historical: [] };
  const errObj = detailQuery.error as ApiClientError | undefined;
  const totalAffectedPeriods = usage.current.reduce((sum, u) => sum + (u.periodsPerWeek ?? 0), 0);

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <DataBoundary
          isLoading={detailQuery.isLoading}
          loadingLabel={`Loading ${params.kind} details...`}
          loadingFallback={<DetailHeaderSkeleton />}
          error={detailQuery.isError ? (errObj ?? new Error('Unable to load resource')) : null}
          data={currentItem}
          onRetry={() => void detailQuery.refetch()}
          emptyFallback={null}
        >
          {(item) => (
            <>
              <PageHeader
                eyebrow={`RESOURCE LIBRARY / ${params.kind.toUpperCase()}`}
                title={item.name}
                description={item.facultyId ?? item.code ?? `${item.building ?? ''} · ${item.number ?? ''}`}
                actions={
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => setEditing((v) => !v)}>
                      {editing ? 'Cancel edit' : 'Edit'}
                    </Button>
                    {params.kind === 'subject' && !item.archivedAt ? (
                      <Button variant="secondary" onClick={() => void handleDuplicate()}>
                        Duplicate
                      </Button>
                    ) : null}
                    {params.kind !== 'subject' ? (
                      <Link href="/resources/availability">
                        <Button variant="secondary">Availability</Button>
                      </Link>
                    ) : null}
                    {item.archivedAt ? (
                      <Button variant="primary" onClick={() => setRestoreOpen(true)}>
                        Restore
                      </Button>
                    ) : (
                      <Button variant="secondary" onClick={() => setArchiveOpen(true)}>
                        Archive
                      </Button>
                    )}
                    <Button variant="danger" onClick={() => void handleDelete()}>
                      Delete (if unused)
                    </Button>
                  </div>
                }
              />

              <div className="grid gap-4 sm:grid-cols-3">
                <Card>
                  <CardContent className="p-4">
                    <p className="mono-label">STATUS</p>
                    <div className="mt-2">
                      <StatusChip
                        tone={item.archivedAt ? 'neutral' : 'success'}
                        icon={item.archivedAt ? 'hollow' : 'check'}
                        label={item.archivedAt ? 'Archived' : 'Active'}
                      />
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="mono-label">
                      {params.kind === 'faculty'
                        ? 'WORKLOAD LIMIT'
                        : params.kind === 'subject'
                          ? 'WEEKLY SCHEDULE'
                          : 'CAPACITY'}
                    </p>
                    <p className="mt-2 text-lg font-semibold text-zinc-100">
                      {params.kind === 'faculty'
                        ? `${item.workload?.minPeriods ?? 0}–${item.workload?.maxPeriods ?? 20} periods/wk`
                        : params.kind === 'subject'
                          ? `${item.periodsPerWeek ?? 0} periods (${item.sessionsPerWeek ?? 0}×${item.consecutivePeriods ?? 1})`
                          : `${item.capacity ?? 0} seats`}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="mono-label">ACTIVE DRAFTS USING IT</p>
                    <p className="mt-2 text-lg font-semibold text-zinc-100">
                      {usage.current.length} project(s)
                    </p>
                  </CardContent>
                </Card>
              </div>

              {editing ? (
                <Card>
                  <CardHeader>
                    <span className="mono-label">EDIT {params.kind.toUpperCase()}</span>
                  </CardHeader>
                  <CardContent className="p-5">
                    <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <FormField id="edit-name" label="NAME" required>
                          <input
                            id="edit-name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className={inputClassName}
                          />
                        </FormField>
                        <FormField id="edit-dept" label="DEPARTMENT" required>
                          <input
                            id="edit-dept"
                            value={department}
                            onChange={(e) => setDepartment(e.target.value)}
                            className={inputClassName}
                          />
                        </FormField>
                      </div>

                      {params.kind === 'faculty' ? (
                        <div className="grid gap-4 sm:grid-cols-4">
                          <FormField id="edit-email" label="EMAIL" className="sm:col-span-2">
                            <input
                              id="edit-email"
                              type="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              className={inputClassName}
                            />
                          </FormField>
                          <FormField id="edit-desig" label="DESIGNATION">
                            <input
                              id="edit-desig"
                              value={designation}
                              onChange={(e) => setDesignation(e.target.value)}
                              className={inputClassName}
                            />
                          </FormField>
                          <FormField id="edit-max" label="MAX PERIODS/WK">
                            <input
                              id="edit-max"
                              type="number"
                              min={1}
                              max={60}
                              value={maxPeriods}
                              onChange={(e) => setMaxPeriods(Number(e.target.value))}
                              className={inputClassName}
                            />
                          </FormField>
                        </div>
                      ) : null}

                      {params.kind === 'subject' ? (
                        <div className="grid gap-4 sm:grid-cols-4">
                          <FormField id="edit-stype" label="TYPE">
                            <select
                              id="edit-stype"
                              value={subType}
                              onChange={(e) => setSubType(e.target.value as SubjectType)}
                              className={inputClassName}
                            >
                              {(['theory', 'laboratory', 'tutorial', 'seminar', 'practical', 'other'] as const).map(
                                (t) => (
                                  <option key={t} value={t}>
                                    {t}
                                  </option>
                                ),
                              )}
                            </select>
                          </FormField>
                          <FormField id="edit-ppw" label="PERIODS/WK">
                            <input
                              id="edit-ppw"
                              type="number"
                              min={1}
                              max={30}
                              value={periodsPerWeek}
                              onChange={(e) => setPeriodsPerWeek(Number(e.target.value))}
                              className={inputClassName}
                            />
                          </FormField>
                          <FormField id="edit-spw" label="SESSIONS/WK">
                            <input
                              id="edit-spw"
                              type="number"
                              min={1}
                              max={30}
                              value={sessionsPerWeek}
                              onChange={(e) => setSessionsPerWeek(Number(e.target.value))}
                              className={inputClassName}
                            />
                          </FormField>
                          <FormField id="edit-con" label="CONSECUTIVE">
                            <input
                              id="edit-con"
                              type="number"
                              min={1}
                              max={8}
                              value={consecutivePeriods}
                              onChange={(e) => setConsecutivePeriods(Number(e.target.value))}
                              className={inputClassName}
                            />
                          </FormField>
                        </div>
                      ) : null}

                      {params.kind === 'room' ? (
                        <div className="grid gap-4 sm:grid-cols-2">
                          <FormField id="edit-rtype" label="ROOM TYPE">
                            <select
                              id="edit-rtype"
                              value={roomType}
                              onChange={(e) => setRoomType(e.target.value as RoomType)}
                              className={inputClassName}
                            >
                              {(
                                [
                                  'classroom',
                                  'laboratory',
                                  'computer_lab',
                                  'science_lab',
                                  'seminar_hall',
                                  'faculty_room',
                                  'other',
                                ] as const
                              ).map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                          </FormField>
                          <FormField id="edit-cap" label="CAPACITY">
                            <input
                              id="edit-cap"
                              type="number"
                              min={1}
                              max={2000}
                              value={capacity}
                              onChange={(e) => setCapacity(Number(e.target.value))}
                              className={inputClassName}
                            />
                          </FormField>
                        </div>
                      ) : null}

                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                          Cancel
                        </Button>
                        <Button type="submit" variant="primary" disabled={saving}>
                          {saving ? 'Saving...' : 'Save changes'}
                        </Button>
                      </div>
                    </form>
                  </CardContent>
                </Card>
              ) : null}

              <div className="grid gap-6 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <span className="mono-label">CURRENT PROJECTS ({usage.current.length})</span>
                  </CardHeader>
                  <CardContent className="p-5 text-sm text-zinc-400">
                    {usage.current.length === 0 ? (
                      <p>Not used in any active draft project.</p>
                    ) : (
                      <ul className="space-y-2">
                        {usage.current.map((u) => (
                          <li key={u.projectId} className="flex justify-between text-zinc-200">
                            <span>{u.projectName}</span>
                            <span className="font-mono text-xs text-zinc-400">
                              {u.projectStatus}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <span className="mono-label">HISTORICAL PROJECTS ({usage.historical.length})</span>
                  </CardHeader>
                  <CardContent className="p-5 text-sm text-zinc-400">
                    {usage.historical.length === 0 ? (
                      <p>No published or archived project history.</p>
                    ) : (
                      <ul className="space-y-2">
                        {usage.historical.map((u) => (
                          <li key={u.projectId} className="flex justify-between text-zinc-200">
                            <span>{u.projectName}</span>
                            <span className="font-mono text-xs text-zinc-400">
                              {u.projectStatus}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </DataBoundary>

        <ConfirmDialog
          open={archiveOpen}
          title={`Archive ${currentItem?.name ?? ''}?`}
          description={`Affects ${usage.current.length} active draft(s) (${totalAffectedPeriods} periods). Published timetables remain unchanged.`}
          confirmLabel="Archive"
          destructive
          onCancel={() => setArchiveOpen(false)}
          onConfirm={() => void handleArchive()}
        />
        <ConfirmDialog
          open={restoreOpen}
          title={`Restore ${currentItem?.name ?? ''}?`}
          description="Restores this resource to the active library and re-checks department and availability readiness."
          confirmLabel="Restore"
          onCancel={() => setRestoreOpen(false)}
          onConfirm={() => void handleRestore()}
        />
      </main>
    </div>
  );
}
