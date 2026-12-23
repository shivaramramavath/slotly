'use client';

import * as React from 'react';
import type { UnavailableCell } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/shared/ui/combobox';

interface PeriodSlot {
  id: string;
  label: string;
  isBreak: boolean;
}

interface AvailabilityMatrixEditorProps {
  workingDays: string[];
  periods: PeriodSlot[];
  value: UnavailableCell[];
  onChange: (next: UnavailableCell[]) => void;
}

export function AvailabilityMatrixEditor({
  workingDays,
  periods,
  value,
  onChange,
}: AvailabilityMatrixEditorProps) {
  const [copyFromDay, setCopyFromDay] = React.useState(workingDays[0] ?? 'Mon');
  const [copyToDay, setCopyToDay] = React.useState(workingDays[1] ?? workingDays[0] ?? 'Tue');
  const [paintTarget, setPaintTarget] = React.useState<'avail' | 'off' | null>(null);

  React.useEffect(() => {
    const stopPainting = () => setPaintTarget(null);
    window.addEventListener('mouseup', stopPainting);
    return () => window.removeEventListener('mouseup', stopPainting);
  }, []);

  const teachingPeriods = React.useMemo(() => periods.filter((p) => !p.isBreak), [periods]);
  const totalTeachingSlots = workingDays.length * teachingPeriods.length;

  const unavailableSet = React.useMemo(() => {
    const s = new Set<string>();
    for (const c of value) s.add(`${c.day}::${c.slotId}`);
    return s;
  }, [value]);

  const unavailableTeachingCount = React.useMemo(() => {
    let count = 0;
    for (const day of workingDays) {
      for (const p of teachingPeriods) {
        if (unavailableSet.has(`${day}::${p.id}`)) count++;
      }
    }
    return count;
  }, [workingDays, teachingPeriods, unavailableSet]);

  const availableCount = Math.max(0, totalTeachingSlots - unavailableTeachingCount);

  function setCellState(day: string, slotId: string, makeOff: boolean) {
    const key = `${day}::${slotId}`;
    const isOff = unavailableSet.has(key);
    if (makeOff === isOff) return;
    if (makeOff) {
      onChange([...value, { day, slotId }]);
    } else {
      onChange(value.filter((c) => !(c.day === day && c.slotId === slotId)));
    }
  }

  function applyMonToFriOnly() {
    const weekend = workingDays.filter((d) => d === 'Sat' || d === 'Sun');
    const cells: UnavailableCell[] = [];
    for (const d of weekend) {
      for (const p of teachingPeriods) cells.push({ day: d, slotId: p.id });
    }
    onChange(cells);
  }

  function applyTimeBand(band: 'mornings' | 'afternoons') {
    const mid = Math.ceil(teachingPeriods.length / 2);
    const offPeriods =
      band === 'mornings' ? teachingPeriods.slice(mid) : teachingPeriods.slice(0, mid);
    const cells: UnavailableCell[] = [];
    for (const d of workingDays) {
      for (const p of offPeriods) cells.push({ day: d, slotId: p.id });
    }
    onChange(cells);
  }

  function toggleDay(day: string) {
    const allOff = teachingPeriods.every((p) => unavailableSet.has(`${day}::${p.id}`));
    const filtered = value.filter((c) => c.day !== day);
    if (allOff) {
      onChange(filtered);
    } else {
      onChange([...filtered, ...teachingPeriods.map((p) => ({ day, slotId: p.id }))]);
    }
  }

  function handleCopyDay() {
    if (!copyFromDay || !copyToDay || copyFromDay === copyToDay) return;
    const sourceSlots = value.filter((c) => c.day === copyFromDay).map((c) => c.slotId);
    const withoutTarget = value.filter((c) => c.day !== copyToDay);
    onChange([...withoutTarget, ...sourceSlots.map((slotId) => ({ day: copyToDay, slotId }))]);
  }

  const dayOptions = workingDays.map((d) => ({ value: d, label: d }));

  return (
    <div className="space-y-3 select-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-zinc-200">
          <span className="font-semibold">{availableCount}</span> of{' '}
          <span className="font-semibold">{totalTeachingSlots}</span> periods available ·{' '}
          <span className="text-zinc-400">{unavailableTeachingCount} off</span>
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" size="sm" variant="secondary" onClick={() => onChange([])}>
            Available all days
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={applyMonToFriOnly}>
            Mon–Fri only
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => applyTimeBand('mornings')}>
            Mornings only
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => applyTimeBand('afternoons')}>
            Afternoons only
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange([])}>
            Reset
          </Button>
        </div>
      </div>

      {workingDays.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-zinc-900/40 p-2 text-xs">
          <span className="text-zinc-400">Copy day:</span>
          <div className="w-28">
            <Combobox
              value={copyFromDay}
              onChange={setCopyFromDay}
              options={dayOptions}
              aria-label="Copy availability from day"
            />
          </div>
          <span className="text-zinc-400">to</span>
          <div className="w-28">
            <Combobox
              value={copyToDay}
              onChange={setCopyToDay}
              options={dayOptions}
              aria-label="Copy availability to day"
            />
          </div>
          <Button type="button" size="sm" variant="secondary" onClick={handleCopyDay}>
            Apply
          </Button>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-lg border border-white/12">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/10 bg-zinc-900/70">
              <th className="sticky left-0 z-10 bg-zinc-900 px-3 py-2 text-left font-mono text-[11px] uppercase text-zinc-400">
                Day
              </th>
              {periods.map((p) => (
                <th
                  key={p.id}
                  className="px-2 py-2 text-center font-mono text-[11px] uppercase text-zinc-400"
                >
                  {p.label}
                  {p.isBreak ? (
                    <span className="block text-[10px] font-normal text-zinc-500">Break</span>
                  ) : null}
                </th>
              ))}
              <th className="px-2 py-2 text-right font-mono text-[11px] uppercase text-zinc-400">
                Day
              </th>
            </tr>
          </thead>
          <tbody>
            {workingDays.map((day) => (
              <tr key={day} className="border-b border-white/10 last:border-b-0">
                <td className="sticky left-0 z-10 bg-zinc-950 px-3 py-2 font-medium text-zinc-200">
                  {day}
                </td>
                {periods.map((p) => {
                  if (p.isBreak) {
                    return (
                      <td key={p.id} className="px-2 py-1.5 text-center">
                        <span className="inline-block rounded border border-white/10 bg-zinc-900/60 px-2 py-1 text-[10px] text-zinc-500">
                          Locked
                        </span>
                      </td>
                    );
                  }
                  const isUnavail = unavailableSet.has(`${day}::${p.id}`);
                  return (
                    <td key={p.id} className="px-1.5 py-1.5 text-center">
                      <button
                        type="button"
                        aria-pressed={!isUnavail}
                        aria-label={`${day} ${p.label} ${isUnavail ? 'unavailable' : 'available'}`}
                        onMouseDown={() => {
                          const nextOff = !isUnavail;
                          setPaintTarget(nextOff ? 'off' : 'avail');
                          setCellState(day, p.id, nextOff);
                        }}
                        onMouseEnter={() => {
                          if (paintTarget) {
                            setCellState(day, p.id, paintTarget === 'off');
                          }
                        }}
                        onClick={(e) => {
                          // Keyboard activation
                          if (e.detail === 0) setCellState(day, p.id, !isUnavail);
                        }}
                        className={`w-full rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                          isUnavail
                            ? 'border-red-500/40 bg-red-500/15 text-red-300 hover:bg-red-500/25'
                            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                        }`}
                      >
                        {isUnavail ? 'Off' : 'Avail'}
                      </button>
                    </td>
                  );
                })}
                <td className="px-2 py-1.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleDay(day)}
                    className="text-[11px] text-zinc-400 underline-offset-2 hover:text-zinc-100 hover:underline"
                  >
                    Toggle
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-zinc-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded border border-emerald-500/40 bg-emerald-500/20" />
          Available (click or drag to paint)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded border border-red-500/40 bg-red-500/20" />
          Unavailable
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded border border-white/15 bg-zinc-900" />
          Break / Lunch (locked)
        </span>
      </div>
    </div>
  );
}
