'use client';

import * as React from 'react';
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

function NewResourceInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { pushToast } = useToast();
  const initialKind = (params.get('kind') as ResourceKind | null) ?? 'faculty';

  const [kind, setKind] = React.useState<ResourceKind>(initialKind);
  const [error, setError] = React.useState<string | null>(null);

  // Faculty fields
  const [facultyId, setFacultyId] = React.useState('');
  const [facName, setFacName] = React.useState('');
  const [facEmail, setFacEmail] = React.useState('');
  const [facDept, setFacDept] = React.useState('CSE');
  const [facDesig, setFacDesig] = React.useState('Associate Professor');
  const [minPeriods, setMinPeriods] = React.useState(10);
  const [maxPeriods, setMaxPeriods] = React.useState(20);

  // Subject fields
  const [subName, setSubName] = React.useState('');
  const [subCode, setSubCode] = React.useState('');
  const [subDept, setSubDept] = React.useState('CSE');
  const [subType, setSubType] = React.useState<SubjectType>('theory');
  const [periodsPerWeek, setPeriodsPerWeek] = React.useState(4);
  const [consecutivePeriods, setConsecutivePeriods] = React.useState(1);
  const [sessionsPerWeek, setSessionsPerWeek] = React.useState(4);

  // Room fields
  const [roomName, setRoomName] = React.useState('');
  const [roomNumber, setRoomNumber] = React.useState('');
  const [building, setBuilding] = React.useState('CSE Block');
  const [floor, setFloor] = React.useState('F1');
  const [capacity, setCapacity] = React.useState(60);
  const [roomType, setRoomType] = React.useState<RoomType>('classroom');
  const [fixedForSectionId, setFixedForSectionId] = React.useState('');

  const approxHours = Math.round((maxPeriods * 50) / 60);
  const scheduleValid = sessionsPerWeek * consecutivePeriods === periodsPerWeek;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (kind === 'faculty') {
        await apiFetch('/resources/faculty', {
          method: 'POST',
          body: {
            facultyId,
            name: facName,
            email: facEmail,
            department: facDept,
            designation: facDesig,
            workload: { minPeriods, maxPeriods },
          },
        });
      } else if (kind === 'subject') {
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

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader
        eyebrow="RESOURCE LIBRARY / NEW"
        title={`Add ${kind}`}
        description="Create a reusable, institution-scoped resource record."
      />

      <div className="flex gap-2">
        {(['faculty', 'subject', 'room'] as ResourceKind[]).map((k) => (
          <Button
            key={k}
            size="sm"
            variant={kind === k ? 'primary' : 'secondary'}
            onClick={() => {
              setKind(k);
              setError(null);
            }}
          >
            {k}
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="p-6">
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {kind === 'faculty' && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="fac-id" label="FACULTY ID">
                    <input
                      id="fac-id"
                      required
                      value={facultyId}
                      onChange={(e) => setFacultyId(e.target.value)}
                      className={inputClassName}
                    />
                  </FormField>
                  <FormField id="fac-name" label="FULL NAME">
                    <input
                      id="fac-name"
                      required
                      value={facName}
                      onChange={(e) => setFacName(e.target.value)}
                      placeholder="e.g. Faculty full name"
                      className={inputClassName}
                    />
                  </FormField>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField id="fac-email" label="EMAIL">
                    <input
                      id="fac-email"
                      type="email"
                      required
                      value={facEmail}
                      onChange={(e) => setFacEmail(e.target.value)}
                      className={inputClassName}
                    />
                  </FormField>
                  <FormField id="fac-dept" label="DEPARTMENT">
                    <input
                      id="fac-dept"
                      required
                      value={facDept}
                      onChange={(e) => setFacDept(e.target.value)}
                      className={inputClassName}
                    />
                  </FormField>
                  <FormField id="fac-desig" label="DESIGNATION">
                    <input
                      id="fac-desig"
                      required
                      value={facDesig}
                      onChange={(e) => setFacDesig(e.target.value)}
                      className={inputClassName}
                    />
                  </FormField>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="fac-min" label="MIN PERIODS / WK">
                    <input
                      id="fac-min"
                      type="number"
                      value={minPeriods}
                      onChange={(e) => setMinPeriods(Number(e.target.value))}
                      className={inputClassName}
                    />
                  </FormField>
                  <FormField
                    id="fac-max"
                    label="MAX PERIODS / WK"
                    hint={`${maxPeriods} periods â‰ˆ ${approxHours} hours at 50 min`}
                  >
                    <input
                      id="fac-max"
                      type="number"
                      value={maxPeriods}
                      onChange={(e) => setMaxPeriods(Number(e.target.value))}
                      className={inputClassName}
                    />
                  </FormField>
                </div>
              </>
            )}

            {kind === 'subject' && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="sub-name" label="SUBJECT NAME">
                    <input
                      id="sub-name"
                      required
                      value={subName}
                      onChange={(e) => setSubName(e.target.value)}
                      placeholder="Java Lab"
                      className={inputClassName}
                    />
                  </FormField>
                  <FormField id="sub-code" label="CODE">
                    <input
                      id="sub-code"
                      required
                      value={subCode}
                      onChange={(e) => setSubCode(e.target.value)}
                      placeholder="CS-3L2"
                      className={inputClassName}
                    />
                  </FormField>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="sub-dept" label="DEPARTMENT">
                    <input
                      id="sub-dept"
                      required
                      value={subDept}
                      onChange={(e) => setSubDept(e.target.value)}
                      className={inputClassName}
                    />
                  </FormField>
                  <FormField id="sub-type" label="TYPE">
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
                  <FormField id="sub-ppw" label="PERIODS / WK">
                    <input
                      id="sub-ppw"
                      type="number"
                      value={periodsPerWeek}
                      onChange={(e) => setPeriodsPerWeek(Number(e.target.value))}
                      className={inputClassName}
                    />
                  </FormField>
                  <FormField id="sub-sess" label="SESSIONS / WK">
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
                  <FormField id="room-name" label="ROOM NAME">
                    <input
                      id="room-name"
                      required
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      placeholder="e.g. Lecture Hall A"
                      className={inputClassName}
                    />
                  </FormField>
                  <FormField id="room-num" label="ROOM NUMBER">
                    <input
                      id="room-num"
                      required
                      value={roomNumber}
                      onChange={(e) => setRoomNumber(e.target.value)}
                      placeholder="C-101"
                      className={inputClassName}
                    />
                  </FormField>
                </div>
                <div className="grid gap-4 sm:grid-cols-4">
                  <FormField id="room-bldg" label="BUILDING" className="sm:col-span-2">
                    <input
                      id="room-bldg"
                      required
                      value={building}
                      onChange={(e) => setBuilding(e.target.value)}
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
                  <FormField id="room-cap" label="CAPACITY">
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
                  <FormField id="room-type" label="ROOM TYPE">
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
                      placeholder="e.g. sec_cse_a"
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
              <Button variant="secondary" onClick={() => router.push('/resources')}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save {kind}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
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
