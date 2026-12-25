'use client';

import * as React from 'react';
import type { InstitutionStructureInput, UnavailableCell } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/shared/api/api-client';
import { cn } from '@/shared/lib/cn';

interface ResourceItem {
  _id: string;
  name: string;
  v: number;
  unavailableCells: UnavailableCell[];
}

export default function AvailabilityWorkspacePage() {
  const { pushToast } = useToast();
  const [kind, setKind] = React.useState<'faculty' | 'room'>('faculty');
  const [items, setItems] = React.useState<ResourceItem[]>([]);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [structure, setStructure] = React.useState<InstitutionStructureInput | null>(null);
  const [overrideMode, setOverrideMode] = React.useState(false);

  React.useEffect(() => {
    apiFetch<InstitutionStructureInput>('/structure').then(setStructure).catch(() => undefined);
  }, []);

  const loadItems = React.useCallback(() => {
    apiFetch<ResourceItem[]>(`/resources/${kind}`)
      .then((list) => {
        setItems(list);
        if (list.length > 0 && !selectedId) {
          setSelectedId(list[0]!._id);
        }
      })
      .catch(() => undefined);
  }, [kind, selectedId]);

  React.useEffect(() => {
    loadItems();
  }, [loadItems]);

  const selected = items.find((i) => i._id === selectedId) ?? items[0] ?? null;
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const workingDays = new Set(structure?.timetableDefaults.workingDays ?? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  const slots = structure?.timetableDefaults.timings ?? [];

  async function toggleCell(day: string, slotId: string) {
    if (!selected || !workingDays.has(day as never)) return;
    const exists = selected.unavailableCells.some((c) => c.day === day && c.slotId === slotId);
    const next = exists
      ? selected.unavailableCells.filter((c) => !(c.day === day && c.slotId === slotId))
      : [...selected.unavailableCells, { day, slotId }];

    const updated = await apiFetch<ResourceItem>(
      `/resources/${kind}/${selected._id}/availability`,
      {
        method: 'PUT',
        body: { unavailableCells: next, expectedV: selected.v },
      },
    );
    setItems((prev) => prev.map((x) => (x._id === updated._id ? updated : x)));
  }

  async function bulk(action: 'set_all_available' | 'reset') {
    if (!selected) return;
    const updated = await apiFetch<ResourceItem>(
      `/resources/${kind}/${selected._id}/availability/bulk`,
      { method: 'POST', body: { action } },
    );
    setItems((prev) => prev.map((x) => (x._id === updated._id ? updated : x)));
    pushToast('Availability updated', 'success');
  }

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="RESOURCE LIBRARY / AVAILABILITY"
          title="Resource availability"
          description="Click any period cell to toggle unavailable. Break, lunch, and non-working days are locked."
          actions={
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={!overrideMode ? 'primary' : 'secondary'}
                onClick={() => setOverrideMode(false)}
              >
                Institution default
              </Button>
              <Button
                size="sm"
                variant={overrideMode ? 'primary' : 'secondary'}
                onClick={() => setOverrideMode(true)}
              >
                Project override
              </Button>
            </div>
          }
        />

        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          <Card>
            <CardHeader>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant={kind === 'faculty' ? 'primary' : 'secondary'}
                  onClick={() => {
                    setKind('faculty');
                    setSelectedId(null);
                  }}
                >
                  Faculty
                </Button>
                <Button
                  size="sm"
                  variant={kind === 'room' ? 'primary' : 'secondary'}
                  onClick={() => {
                    setKind('room');
                    setSelectedId(null);
                  }}
                >
                  Rooms
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-1 p-2">
              {items.map((item) => (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => setSelectedId(item._id)}
                  className={cn(
                    'block w-full rounded-lg px-3 py-2 text-left text-sm',
                    selected?._id === item._id
                      ? 'bg-white/10 text-zinc-100'
                      : 'text-zinc-400 hover:bg-white/5',
                  )}
                >
                  {item.name}
                </button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-zinc-100">
                  {selected?.name ?? 'Select a resource'}
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => void bulk('set_all_available')}>
                    Set all available
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void bulk('reset')}>
                    Reset
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto p-4">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr>
                    <th className="mono-label p-2 text-left">Slot</th>
                    {days.map((d) => (
                      <th key={d} className="mono-label p-2 text-center">
                        {d}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {slots.map((slot) => {
                    const isBreakOrLunch = slot.type !== 'period';
                    return (
                      <tr key={slot.id} className="border-t border-white/5">
                        <td className="p-2 font-mono text-zinc-300">
                          {slot.label}
                          <div className="text-[10px] text-zinc-500">{slot.startTime}</div>
                        </td>
                        {days.map((d) => {
                          const isNonWorking = !workingDays.has(d as never);
                          const isUnavailable = selected?.unavailableCells.some(
                            (c) => c.day === d && c.slotId === slot.id,
                          );
                          return (
                            <td key={d} className="p-1 text-center">
                              {isNonWorking ? (
                                <span className="block rounded bg-zinc-900/60 py-2 text-[10px] text-zinc-600">
                                  NON-WORKING
                                </span>
                              ) : isBreakOrLunch ? (
                                <span className="block rounded bg-zinc-900/60 py-2 text-[10px] text-zinc-500">
                                  {slot.label.toUpperCase()}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void toggleCell(d, slot.id)}
                                  className={cn(
                                    'w-full rounded border py-2 text-[11px] transition-colors',
                                    isUnavailable
                                      ? 'border-red-500/40 bg-red-500/15 text-red-300'
                                      : 'border-white/10 bg-zinc-950/60 text-zinc-300 hover:bg-white/5',
                                  )}
                                >
                                  {isUnavailable ? 'Unavailable' : 'Available'}
                                </button>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
