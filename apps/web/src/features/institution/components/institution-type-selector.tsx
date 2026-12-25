'use client';

import * as React from 'react';
import type { InstitutionType } from '@slotly/contracts';
import {
  BookOpen,
  Building2,
  Check,
  GraduationCap,
  Layers,
  School,
  SlidersHorizontal,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { INSTITUTION_TYPE_OPTIONS } from '../model/wizard-helpers';

const TYPE_ICONS: Record<InstitutionType, React.ComponentType<{ className?: string }>> = {
  University: GraduationCap,
  College: Building2,
  School: School,
  'Coaching Centre': BookOpen,
  'Sections Only': Layers,
  Custom: SlidersHorizontal,
};

export interface InstitutionTypeSelectorProps {
  value: InstitutionType;
  onChange: (next: InstitutionType) => void;
  disabled?: boolean;
}

export function InstitutionTypeSelector({
  value,
  onChange,
  disabled,
}: InstitutionTypeSelectorProps) {
  const refs = React.useRef<Array<HTMLButtonElement | null>>([]);

  function handleKeyDown(e: React.KeyboardEvent, idx: number) {
    const len = INSTITUTION_TYPE_OPTIONS.length;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (idx + 1) % len;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (idx - 1 + len) % len;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      const target = INSTITUTION_TYPE_OPTIONS[nextIdx]!;
      onChange(target.value);
      refs.current[nextIdx]?.focus();
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span id="wiz-type-label" className="mono-label text-zinc-300">
          INSTITUTION TYPE <span className="text-slotly-yellow">*</span>
        </span>
        <span className="text-xs text-zinc-400">
          Shapes the academic hierarchy preset in Step 2
        </span>
      </div>

      <div
        role="radiogroup"
        aria-labelledby="wiz-type-label"
        className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
      >
        {INSTITUTION_TYPE_OPTIONS.map((opt, idx) => {
          const Icon = TYPE_ICONS[opt.value];
          const selected = value === opt.value;
          return (
            <button
              key={opt.value}
              ref={(el) => {
                refs.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(opt.value)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={cn(
                'group flex min-h-[84px] flex-col justify-between rounded-xl border p-3 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-yellow-400/40 disabled:cursor-not-allowed disabled:opacity-60',
                selected
                  ? 'border-slotly-yellow/70 bg-slotly-yellow/[0.08] text-zinc-100'
                  : 'border-white/15 bg-zinc-950/60 text-zinc-300 hover:border-white/25 hover:bg-white/[0.03]',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-medium text-zinc-100">
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      selected ? 'text-slotly-yellow' : 'text-zinc-400',
                    )}
                    aria-hidden="true"
                  />
                  <span>{opt.label}</span>
                </span>
                {selected ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-slotly-yellow/50 bg-slotly-yellow/15 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-slotly-yellow">
                    <Check className="h-2.5 w-2.5" aria-hidden="true" />
                    Selected
                  </span>
                ) : (
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-white/25"
                    aria-hidden="true"
                  />
                )}
              </div>
              <p className="mt-1.5 text-xs leading-snug text-zinc-400">{opt.description}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
