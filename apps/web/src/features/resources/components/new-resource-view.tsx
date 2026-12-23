'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ResourceKind, RoomType, SubjectType } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { useToast } from '@/components/ui/toast';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import { FormSkeleton } from '@/shared/ui/skeletons';
import { FacultyForm } from './faculty-form';

const KIND_LABELS: Record<ResourceKind, { tab: string; plural: string; title: string }> = {
  faculty: { tab: 'Faculty', plural: 'Faculty', title: 'Add faculty' },
  subject: { tab: 'Subject', plural: 'Subjects', title: 'Add subject' },
  room: { tab: 'Room', plural: 'Rooms', title: 'Add room' },
};

function NewResourceInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { pushToast } = useToast();
  const initialKind = (params.get('kind') as ResourceKind | null) ?? 'faculty';

  const [kind, setKind] = React.useState<ResourceKind>(initialKind);
  const [error, setError] = React.useState<string | null>(null);

  // Subject fields (no prefilled defaults)
  const [subName, setSubName] = React.useState('');
  const [subCode, setSubCode] = React.useState('');
  const [subDept, setSubDept] = React.useState('');
  const [subType, setSubType] = React.useState<SubjectType>('theory');
  const [periodsPerWeek, setPeriodsPerWeek] = React.useState(4);
  const [consecutivePeriods, setConsecutivePeriods] = React.useState(1);
  const [sessionsPerWeek, setSessionsPerWeek] = React.useState(4);

  // Room fields
  const [roomName, setRoomName] = React.useState('');
  const [roomNumber, setRoomNumber] = React.useState('');
  const [building, setBuilding] = React.useState('');
  const [floor, setFloor] = React.useState('G');
  const [capacity, setCapacity] = React.useState(60);
  const [roomType, setRoomType] = React.useState<RoomType>('classroom');
  const [fixedForSectionId, setFixedForSectionId] = React.useState('');

  const scheduleValid = sessionsPerWeek * consecutivePeriods === periodsPerWeek;

  async function handleSubjectOrRoomSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (kind === 'subject') {
        await apiFetch('/resources/subject', {
          method: 'POST',
          body: {
            name: subName,
            code: subCode,
            department: subDept,
            type: subType,
            periodsPerWeek,
            consecutivePeriods,
            sessionsPerWeek,
          },
        });
      } else {
        const res = await apiFetch<{ warnings: string[] }>('/resources/room', {
          method: 'POST',
          body: {
            name: roomName,
            number: roomNumber,
            building,
            floor,
            capacity,
            type: roomType,
            fixedForSectionId: fixedForSectionId.trim() || null,
          },
        });
        if (res.warnings?.length) {
          pushToast(res.warnings[0]!, 'warning');
        }
      }
      pushToast('Resource created', 'success');
      router.push('/resources');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to save resource');
    }
  }

  const meta = KIND_LABELS[kind];

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-muted-foreground">
        <Link href="/setup/structure" className="hover:text-foreground">
          Setup
        </Link>
        <span>/</span>
        <Link href="/resources" className="hover:text-foreground">
          Resource library
        </Link>
        <span>/</span>
        <Link href={`/resources?kind=${kind}`} className="hover:text-foreground">
          {meta.plural}
        </Link>
        <span>/</span>
        <span className="text-foreground">{meta.title}</span>
      </nav>

      <PageHeader
        title={meta.title}
        description="Create a reusable, institution-scoped resource record."
      />

      <div
        role="tablist"
        aria-label="Resource type"
        className="inline-flex rounded-lg border border-border bg-card p-1"
      >
        {(['faculty', 'subject', 'room'] as ResourceKind[]).map((k) => {
          const active = kind === k;
          return (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setKind(k);
                setError(null);
              }}
              className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-muted text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {KIND_LABELS[k].tab}
            </button>
          );
        })}
      </div>

      {kind === 'faculty' ? (
        <FacultyForm
          onSuccess={() => router.push('/resources')}
          onCancel={() => router.push('/resources')}
        />
      ) : (
        <Card>
          <CardContent className="p-6">
            <form onSubmit={(e) => void handleSubjectOrRoomSubmit(e)} className="space-y-4">
              {kind === 'subject' && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField id="sub-name" label="SUBJECT NAME *">
                      <input
                        id="sub-name"
                        required
                        value={subName}
                        onChange={(e) => setSubName(e.target.value)}
                        placeholder="e.g. Data Structures"
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField id="sub-code" label="CODE *">
                      <input
                        id="sub-code"
                        required
                        value={subCode}
                        onChange={(e) => setSubCode(e.target.value)}
                        placeholder="e.g. CS-201"
                        className={inputClassName}
                      />
                    </FormField>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField id="sub-dept" label="DEPARTMENT *">
                      <input
                        id="sub-dept"
                        required
                        value={subDept}
                        onChange={(e) => setSubDept(e.target.value)}
                        placeholder="Select or enter department"
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField id="sub-type" label="TYPE *">
                      <select
                        id="sub-type"
                        value={subType}
                        onChange={(e) => setSubType(e.target.value as SubjectType)}
                        className={inputClassName}
                      >
                        <option value="theory">Theory</option>
                        <option value="laboratory">Laboratory</option>
                        <option value="tutorial">Tutorial</option>
                        <option value="seminar">Seminar</option>
                        <option value="practical">Practical</option>
                        <option value="other">Other</option>
                      </select>
                    </FormField>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <FormField id="sub-ppw" label="PERIODS / WK *">
                      <input
                        id="sub-ppw"
                        type="number"
                        value={periodsPerWeek}
                        onChange={(e) => setPeriodsPerWeek(Number(e.target.value))}
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField id="sub-sess" label="SESSIONS / WK *">
                      <input
                        id="sub-sess"
                        type="number"
                        value={sessionsPerWeek}
                        onChange={(e) => setSessionsPerWeek(Number(e.target.value))}
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField id="sub-cons" label="CONSECUTIVE">
                      <input
                        id="sub-cons"
                        type="number"
                        value={consecutivePeriods}
                        onChange={(e) => setConsecutivePeriods(Number(e.target.value))}
                        className={inputClassName}
                      />
                    </FormField>
                  </div>
                  <p
                    className={
                      scheduleValid ? 'text-xs text-emerald-400' : 'text-xs text-red-400'
                    }
                  >
                    {sessionsPerWeek} × {consecutivePeriods} = {sessionsPerWeek * consecutivePeriods}{' '}
                    periods
                    {scheduleValid
                      ? ', so this works'
                      : ` (must equal ${periodsPerWeek} periods per week)`}
                  </p>
                </>
              )}

              {kind === 'room' && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField id="room-name" label="ROOM NAME *">
                      <input
                        id="room-name"
                        required
                        value={roomName}
                        onChange={(e) => setRoomName(e.target.value)}
                        placeholder="e.g. Lecture Hall A"
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField id="room-num" label="ROOM NUMBER *">
                      <input
                        id="room-num"
                        required
                        value={roomNumber}
                        onChange={(e) => setRoomNumber(e.target.value)}
                        placeholder="e.g. C-101"
                        className={inputClassName}
                      />
                    </FormField>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-4">
                    <FormField id="room-bldg" label="BUILDING *" className="sm:col-span-2">
                      <input
                        id="room-bldg"
                        required
                        value={building}
                        onChange={(e) => setBuilding(e.target.value)}
                        placeholder="e.g. Main Block"
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField id="room-floor" label="FLOOR">
                      <input
                        id="room-floor"
                        value={floor}
                        onChange={(e) => setFloor(e.target.value)}
                        className={inputClassName}
                      />
                    </FormField>
                    <FormField id="room-cap" label="CAPACITY *">
                      <input
                        id="room-cap"
                        type="number"
                        value={capacity}
                        onChange={(e) => setCapacity(Number(e.target.value))}
                        className={inputClassName}
                      />
                    </FormField>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField id="room-type" label="ROOM TYPE *">
                      <select
                        id="room-type"
                        value={roomType}
                        onChange={(e) => setRoomType(e.target.value as RoomType)}
                        className={inputClassName}
                      >
                        <option value="classroom">Classroom</option>
                        <option value="laboratory">Laboratory</option>
                        <option value="computer_lab">Computer Lab</option>
                        <option value="science_lab">Science Lab</option>
                        <option value="seminar_hall">Seminar Hall</option>
                        <option value="faculty_room">Faculty Room (never used for teaching)</option>
                        <option value="other">Other</option>
                      </select>
                    </FormField>
                    <FormField id="room-fixed" label="FIXED FOR SECTION" optional>
                      <input
                        id="room-fixed"
                        value={fixedForSectionId}
                        onChange={(e) => setFixedForSectionId(e.target.value)}
                        placeholder="Optional section ID"
                        className={inputClassName}
                      />
                    </FormField>
                  </div>
                </>
              )}

              {error ? (
                <p role="alert" className="text-xs text-red-400">
                  {error}
                </p>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => router.push('/resources')}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Save {kind}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </main>
  );
}

export function NewResourceView() {
  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <React.Suspense
        fallback={
          <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
            <FormSkeleton fields={6} />
          </main>
        }
      >
        <NewResourceInner />
      </React.Suspense>
    </div>
  );
}
