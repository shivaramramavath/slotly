'use client';

import * as React from 'react';
import type { UnavailableCell } from '@slotly/contracts';
import { Button } from '@/components/ui/button';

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

  const teachingPeriods = React.useMemo(() => periods.filter((p) => !p.isBreak), [periods]);
  const totalTeachingSlots = workingDays.length * teachingPeriods.length;

  const unavailableSet = React.useMemo(() => {
    const s = new Set<string>();
    for (const c of value) {
      s.add(`${c.day}::${c.slotId}`);
    }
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

  function toggleCell(day: string, slotId: string) {
    const key = `${day}::${slotId}`;
    if (unavailableSet.has(key)) {
      onChange(value.filter((c) => !(c.day === day && c.slotId === slotId)));
    } else {
      onChange([...value, { day, slotId }]);
    }
  }

  function markDayUnavailable(day: string) {
    const filtered = value.filter((c) => c.day !== day);
    const added = teachingPeriods.map((p) => ({ day, slotId: p.id }));
    onChange([...filtered, ...added]);
  }

  function handleCopyDay() {
    if (!copyFromDay || !copyToDay || copyFromDay === copyToDay) return;
    const sourceSlots = value.filter((c) => c.day === copyFromDay).map((c) => c.slotId);
    const withoutTarget = value.filter((c) => c.day !== copyToDay);
    const copied = sourceSlots.map((slotId) => ({ day: copyToDay, slotId }));
    onChange([...withoutTarget, ...copied]);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-foreground">
          <span className="font-semibold">{availableCount}</span> of{' '}
          <span className="font-semibold">{totalTeachingSlots}</span> periods available
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => onChange([])}>
            Set all available
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange([])}>
            Reset
          </Button>
          {workingDays.length > 1 && (
            <div className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs">
              <span className="text-muted-foreground">Copy</span>
              <select
                aria-label="Copy availability from day"
                value={copyFromDay}
                onChange={(e) => setCopyFromDay(e.target.value)}
                className="bg-transparent text-foreground outline-none"
              >
                {workingDays.map((d) => (
                  <option key={d} value={d} className="bg-card">
                    {d}
                  </option>
                ))}
              </select>
              <span className="text-muted-foreground">to</span>
              <select
                aria-label="Copy availability to day"
                value={copyToDay}
                onChange={(e) => setCopyToDay(e.target.value)}
                className="bg-transparent text-foreground outline-none"
              >
                {workingDays.map((d) => (
                  <option key={d} value={d} className="bg-card">
                    {d}
                  </option>
                ))}
              </select>
              <Button type="button" size="sm" variant="ghost" onClick={handleCopyDay}>
                Apply
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/30">
              <th className="px-3 py-2 text-left font-mono uppercase text-muted-foreground">
                Day
              </th>
              {periods.map((p) => (
                <th
                  key={p.id}
                  className="px-2 py-2 text-center font-mono uppercase text-muted-foreground"
                >
                  {p.label}
                  {p.isBreak && <span className="block text-[10px] opacity-70">Break</span>}
                </th>
              ))}
              <th className="px-2 py-2 text-right font-mono uppercase text-muted-foreground">
                Quick
              </th>
            </tr>
          </thead>
          <tbody>
            {workingDays.map((day) => (
              <tr key={day} className="border-b border-border/60 last:border-b-0">
                <td className="px-3 py-2 font-medium text-foreground">{day}</td>
                {periods.map((p) => {
                  if (p.isBreak) {
                    return (
                      <td key={p.id} className="px-2 py-1.5 text-center">
                        <span
                          title="Break / Lunch is locked"
                          className="inline-block rounded border border-border/60 bg-muted/20 px-2 py-1 text-[10px] text-muted-foreground"
                        >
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
                        onClick={() => toggleCell(day, p.id)}
                        className={`w-full rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                          isUnavail
                            ? 'border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20'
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
                    onClick={() => markDayUnavailable(day)}
                    className="text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                  >
                    Mark off
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
