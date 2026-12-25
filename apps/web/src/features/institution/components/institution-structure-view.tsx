'use client';

import * as React from 'react';
import type {
  DefaultsDiffItem,
  InstitutionStructureInput,
  InstitutionType,
  TimetableDefaults,
  TimingSlot,
  WorkingDay,
} from '@slotly/contracts';
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { useToast } from '@/components/ui/toast';
import { ApiClientError, apiFetch } from '@/shared/api/api-client';
import { cn } from '@/shared/lib/cn';
import { LoadingState } from '@/shared/data-states/LoadingState';
import { FormSkeleton } from '@/shared/ui/skeletons';

const TYPES: InstitutionType[] = [
  'University',
  'College',
  'School',
  'Coaching Centre',
  'Sections Only',
  'Custom',
];

const DAYS: WorkingDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function recalcClient(dayStart: string, slots: TimingSlot[]): TimingSlot[] {
  const [hStr, mStr] = dayStart.split(':');
  let cursor = Number(hStr || 9) * 60 + Number(mStr || 0);
  let periodCounter = 0;
  return slots.map((s, idx) => {
    const startH = String(Math.floor((cursor % 1440) / 60)).padStart(2, '0');
    const startM = String(cursor % 60).padStart(2, '0');
    cursor += Math.max(1, s.durationMinutes);
    const endH = String(Math.floor((cursor % 1440) / 60)).padStart(2, '0');
    const endM = String(cursor % 60).padStart(2, '0');
    let label = s.label;
    if (s.type === 'period') {
      periodCounter += 1;
      if (/^P\d+$/.test(label)) {
        label = `P${periodCounter}`;
      }
    }
    return { ...s, label, order: idx, startTime: `${startH}:${startM}`, endTime: `${endH}:${endM}` };
  });
}

export function InstitutionStructureView() {
  const { pushToast } = useToast();
  const [data, setData] = React.useState<InstitutionStructureInput | null>(null);
  const [initialDefaults, setInitialDefaults] = React.useState<TimetableDefaults | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [dragIdx, setDragIdx] = React.useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = React.useState<number | null>(null);

  React.useEffect(() => {
    apiFetch<InstitutionStructureInput>('/structure')
      .then((res) => {
        setData(res);
        setInitialDefaults(res.timetableDefaults);
      })
      .catch(() => undefined);
  }, []);

  async function switchType(nextType: InstitutionType) {
    if (!data) return;
    const preset = await apiFetch<{ levels: InstitutionStructureInput['levels'] }>(
      `/structure/preset?type=${encodeURIComponent(nextType)}`,
    );
    setData({ ...data, type: nextType, levels: preset.levels });
  }

  function moveLevel(idx: number, dir: -1 | 1) {
    if (!data) return;
    const next = [...data.levels];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    const a = next[idx]!;
    const b = next[target]!;
    next[idx] = { ...b, order: idx };
    next[target] = { ...a, order: target };
    setData({ ...data, levels: next });
  }

  function toggleDay(day: WorkingDay) {
    if (!data) return;
    const exists = data.timetableDefaults.workingDays.includes(day);
    const nextDays = exists
      ? data.timetableDefaults.workingDays.filter((d) => d !== day)
      : [...data.timetableDefaults.workingDays, day];
    setData({
      ...data,
      timetableDefaults: { ...data.timetableDefaults, workingDays: nextDays },
    });
  }

  function updateTimings(nextSlots: TimingSlot[], nextDayStart?: string) {
    if (!data) return;
    const ds = nextDayStart ?? data.timetableDefaults.dayStart;
    const recalced = recalcClient(ds, nextSlots);
    setData({
      ...data,
      timetableDefaults: {
        ...data.timetableDefaults,
        dayStart: ds,
        periodsPerDay: recalced.filter((s) => s.type === 'period').length,
        timings: recalced,
      },
    });
  }

  function moveTimingSlot(fromIdx: number, toIdx: number) {
    if (!data) return;
    const list = [...data.timetableDefaults.timings];
    if (toIdx < 0 || toIdx >= list.length || fromIdx === toIdx) return;
    const [moved] = list.splice(fromIdx, 1);
    if (!moved) return;
    list.splice(toIdx, 0, moved);
    updateTimings(list);
  }

  async function handleSave() {
    if (!data) return;
    try {
      const res = await apiFetch<{
        structure: InstitutionStructureInput;
        defaultsDiff: DefaultsDiffItem[];
      }>('/structure', {
        method: 'PUT',
        body: data,
      });
      setData(res.structure);
      setInitialDefaults(res.structure.timetableDefaults);
      setConfirmOpen(false);
      pushToast('Institution structure & defaults saved', 'success');
    } catch (err) {
      pushToast(err instanceof ApiClientError ? err.message : 'Save failed', 'error');
    }
  }

  if (!data) {
    return (
      <div className="min-h-screen">
        <TopNav role="DESIGNER" />
        <main className="mx-auto max-w-6xl px-4 py-8">
          <LoadingState message="Loading institution structure...">
            <FormSkeleton fields={6} />
          </LoadingState>
        </main>
      </div>
    );
  }

  const diffPreview: DefaultsDiffItem[] = initialDefaults
    ? [
        {
          field: 'Periods per day',
          before: String(initialDefaults.periodsPerDay),
          after: String(data.timetableDefaults.periodsPerDay),
          changed: initialDefaults.periodsPerDay !== data.timetableDefaults.periodsPerDay,
        },
        {
          field: 'Working days',
          before: initialDefaults.workingDays.join(', '),
          after: data.timetableDefaults.workingDays.join(', '),
          changed:
            initialDefaults.workingDays.join(', ') !==
            data.timetableDefaults.workingDays.join(', '),
        },
        {
          field: 'Day start',
          before: initialDefaults.dayStart,
          after: data.timetableDefaults.dayStart,
          changed: initialDefaults.dayStart !== data.timetableDefaults.dayStart,
        },
      ]
    : [];

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="SETUP / INSTITUTION STRUCTURE"
          title="Institution structure"
          description="The single source for your academic structure and timetable defaults."
          actions={
            <Button variant="primary" onClick={() => setConfirmOpen(true)}>
              Save defaults
            </Button>
          }
        />

        <div className="grid gap-4 sm:grid-cols-4">
          {[
            { label: 'ACADEMIC YEAR', val: data.academicYear, hint: 'The year your timetables belong to.' },
            { label: 'ACADEMIC TERM', val: data.currentTerm, hint: 'One timetable project covers one term.' },
            { label: 'YEAR OF STUDY', val: data.yearOfStudyLabel, hint: 'A level in a program. Different from academic year.' },
            { label: 'SEMESTER', val: data.semesterLabel, hint: 'Half of a year of study.' },
          ].map((c) => (
            <Card key={c.label}>
              <CardContent className="space-y-1 p-4">
                <p className="mono-label">{c.label}</p>
                <p className="text-lg font-semibold text-zinc-100">{c.val}</p>
                <p className="text-xs text-zinc-500">{c.hint}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <span className="mono-label">INSTITUTION TYPE AND ACADEMIC HIERARCHY</span>
            </CardHeader>
            <CardContent className="space-y-4 p-5">
              <div className="flex flex-wrap gap-1.5">
                {TYPES.map((t) => (
                  <Button
                    key={t}
                    size="sm"
                    variant={data.type === t ? 'primary' : 'secondary'}
                    onClick={() => void switchType(t)}
                  >
                    {t}
                  </Button>
                ))}
              </div>

              <div className="space-y-2">
                {data.levels.map((lvl, idx) => (
                  <div
                    key={lvl.key}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={lvl.required}
                        checked={lvl.enabled}
                        onChange={(e) =>
                          setData({
                            ...data,
                            levels: data.levels.map((x, i) =>
                              i === idx ? { ...x, enabled: e.target.checked } : x,
                            ),
                          })
                        }
                        className="h-4 w-4 accent-yellow-400"
                      />
                      <input
                        value={lvl.label}
                        onChange={(e) =>
                          setData({
                            ...data,
                            levels: data.levels.map((x, i) =>
                              i === idx ? { ...x, label: e.target.value } : x,
                            ),
                          })
                        }
                        className="rounded border border-white/10 bg-zinc-950 px-2 py-1 text-sm text-zinc-100"
                      />
                      {lvl.label !== lvl.originalLabel ? (
                        <span className="text-xs text-zinc-500">({lvl.originalLabel})</span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="mono-label">{lvl.required ? 'REQUIRED' : 'OPTIONAL'}</span>
                      <Button size="sm" variant="ghost" onClick={() => moveLevel(idx, -1)}>
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => moveLevel(idx, 1)}>
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <span className="mono-label">ACADEMIC STRUCTURE PREVIEW</span>
              </CardHeader>
              <CardContent className="space-y-1.5 p-5">
                {data.levels
                  .filter((l) => l.enabled)
                  .map((l, idx) => (
                    <div
                      key={l.key}
                      style={{ paddingLeft: `${idx * 12}px` }}
                      className="flex items-center justify-between text-sm text-zinc-200"
                    >
                      <span>{l.label}</span>
                      <span className="mono-label">{l.required ? 'REQUIRED' : 'OPTIONAL'}</span>
                    </div>
                  ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <span className="mono-label">WHERE THESE ARE USED</span>
              </CardHeader>
              <CardContent className="space-y-2 p-5 text-xs text-zinc-400">
                <p className="text-zinc-200">New projects inherit these automatically</p>
                <p>Existing projects keep their values (shows UPDATED notice)</p>
                <p>Published timetables never change</p>
              </CardContent>
            </Card>
          </div>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <span className="mono-label">DEFAULT TIMETABLE CONFIGURATION</span>
              <span className="mono-label">USED BY NEW PROJECTS</span>
            </div>
          </CardHeader>
          <CardContent className="grid gap-6 p-6 lg:grid-cols-2">
            <div className="space-y-4">
              <div>
                <p className="mono-label mb-2">WORKING DAYS</p>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.map((d) => {
                    const active = data.timetableDefaults.workingDays.includes(d);
                    return (
                      <Button
                        key={d}
                        size="sm"
                        variant={active ? 'primary' : 'secondary'}
                        onClick={() => toggleDay(d)}
                      >
                        {d}
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="day-start" className="mono-label block mb-1">
                  DAY START TIME
                </label>
                <input
                  id="day-start"
                  type="time"
                  value={data.timetableDefaults.dayStart}
                  onChange={(e) => updateTimings(data.timetableDefaults.timings, e.target.value)}
                  className="rounded-lg border border-white/15 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="mono-label">PERIOD TIMINGS</p>
                <span className="text-xs text-zinc-400">
                  Drag or use arrows to move periods, breaks, and lunch
                </span>
              </div>
              {data.timetableDefaults.timings.map((slot, idx) => (
                <div
                  key={slot.id}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverIdx !== idx) setDragOverIdx(idx);
                  }}
                  onDragLeave={() => {
                    if (dragOverIdx === idx) setDragOverIdx(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIdx !== null && dragIdx !== idx) {
                      moveTimingSlot(dragIdx, idx);
                    }
                    setDragIdx(null);
                    setDragOverIdx(null);
                  }}
                  onDragEnd={() => {
                    setDragIdx(null);
                    setDragOverIdx(null);
                  }}
                  className={cn(
                    'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm transition-colors',
                    dragOverIdx === idx
                      ? 'border-slotly-yellow/70 bg-slotly-yellow/10'
                      : slot.type === 'lunch'
                        ? 'border-amber-500/30 bg-amber-500/[0.05]'
                        : slot.type === 'break'
                          ? 'border-sky-500/30 bg-sky-500/[0.05]'
                          : 'border-white/10',
                    dragIdx === idx && 'opacity-50',
                  )}
                >
                  <div className="flex items-center gap-2">
                    <GripVertical
                      className="h-4 w-4 shrink-0 cursor-grab text-zinc-500"
                      aria-hidden="true"
                    />
                    <span className="font-medium text-zinc-200">{slot.label}</span>
                    {slot.type !== 'period' ? (
                      <span className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-400">
                        {slot.type}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-zinc-400">
                      {slot.startTime} – {slot.endTime}
                    </span>
                    <input
                      type="number"
                      min={5}
                      max={180}
                      aria-label={`${slot.label} duration in minutes`}
                      value={slot.durationMinutes}
                      onChange={(e) => {
                        const mins = Number(e.target.value || 10);
                        updateTimings(
                          data.timetableDefaults.timings.map((s, i) =>
                            i === idx ? { ...s, durationMinutes: mins } : s,
                          ),
                        );
                      }}
                      className="w-16 rounded border border-white/15 bg-zinc-950 px-2 py-1 text-right font-mono text-xs text-zinc-100"
                    />
                    <button
                      type="button"
                      aria-label={`Move ${slot.label} up`}
                      disabled={idx === 0}
                      onClick={() => moveTimingSlot(idx, idx - 1)}
                      className="rounded p-1 text-zinc-400 hover:bg-white/5 hover:text-zinc-100 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${slot.label} down`}
                      disabled={idx === data.timetableDefaults.timings.length - 1}
                      onClick={() => moveTimingSlot(idx, idx + 1)}
                      className="rounded p-1 text-zinc-400 hover:bg-white/5 hover:text-zinc-100 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${slot.label}`}
                      onClick={() =>
                        updateTimings(
                          data.timetableDefaults.timings.filter((_, i) => i !== idx),
                        )
                      }
                      className="rounded p-1 text-zinc-500 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              <div className="flex gap-2 pt-2">
                {(['period', 'break', 'lunch'] as const).map((slotType) => (
                  <Button
                    key={slotType}
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      updateTimings([
                        ...data.timetableDefaults.timings,
                        {
                          id: `${slotType}_${Date.now()}`,
                          type: slotType,
                          label:
                            slotType === 'period'
                              ? `P${data.timetableDefaults.periodsPerDay + 1}`
                              : slotType === 'break'
                                ? 'Break'
                                : 'Lunch',
                          durationMinutes: slotType === 'break' ? 15 : 50,
                          startTime: '00:00',
                          endTime: '00:00',
                          order: data.timetableDefaults.timings.length,
                        },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" /> Add {slotType}
                  </Button>
                ))}
              </div>
              <p className="text-xs text-zinc-500">
                Later timings recalculate automatically when you change an earlier one.
              </p>
            </div>
          </CardContent>
        </Card>
      </main>

      {confirmOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-slotly-surface p-6 space-y-4">
            <h2 className="text-lg font-semibold text-zinc-100">Update institution defaults?</h2>
            <p className="text-sm text-zinc-400">
              You are changing the default timetable configuration.
            </p>
            <div className="divide-y divide-white/10 rounded-lg border border-white/10 text-sm">
              {diffPreview.map((d) => (
                <div key={d.field} className="flex justify-between px-3 py-2">
                  <span className="text-zinc-400">{d.field}</span>
                  <span className="text-zinc-100">
                    {d.changed ? `${d.before} → ${d.after}` : `${d.after} · unchanged`}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-xs text-zinc-400">
              New projects will inherit these updated settings. Existing projects and published
              timetables will remain unchanged.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => void handleSave()}>
                Save New Defaults
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
