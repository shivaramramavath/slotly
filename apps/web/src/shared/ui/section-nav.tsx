'use client';

import * as React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Circle } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import type { SectionStatus } from './form-section';

export interface SectionNavItem {
  id: string;
  number: string;
  title: string;
  status: SectionStatus;
}

const ICON_BY_STATUS: Record<SectionStatus, React.ComponentType<{ className?: string }>> = {
  not_started: Circle,
  complete: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
};

const ICON_COLOR: Record<SectionStatus, string> = {
  not_started: 'text-zinc-500',
  complete: 'text-emerald-400',
  warning: 'text-amber-400',
  error: 'text-red-400',
};

export function SectionNav({ items }: { items: SectionNavItem[] }) {
  const [activeId, setActiveId] = React.useState<string>(items[0]?.id ?? '');

  React.useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || items.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
            break;
          }
        }
      },
      { rootMargin: '-20% 0px -65% 0px', threshold: 0.05 },
    );

    for (const item of items) {
      const el = document.getElementById(item.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [items]);

  function scrollToSection(id: string) {
    setActiveId(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  return (
    <nav aria-label="Form sections" className="w-full">
      {/* Compact horizontal strip on mobile/tablet */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden">
        {items.map((item) => {
          const Icon = ICON_BY_STATUS[item.status];
          const active = activeId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToSection(item.id)}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                active
                  ? 'border-white/25 bg-zinc-800 text-zinc-100'
                  : 'border-white/10 bg-zinc-950/60 text-zinc-400 hover:text-zinc-200',
              )}
            >
              <Icon className={cn('h-3.5 w-3.5', ICON_COLOR[item.status])} />
              <span>{item.title}</span>
            </button>
          );
        })}
      </div>

      {/* Vertical rail on desktop */}
      <div className="hidden space-y-1 rounded-xl border border-white/12 bg-zinc-950/70 p-2 lg:block">
        <p className="px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
          SECTIONS
        </p>
        {items.map((item) => {
          const Icon = ICON_BY_STATUS[item.status];
          const active = activeId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToSection(item.id)}
              className={cn(
                'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors',
                active
                  ? 'bg-zinc-800/90 font-medium text-zinc-100'
                  : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200',
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="font-mono text-[10px] text-zinc-500">{item.number}</span>
                <span className="truncate">{item.title}</span>
              </span>
              <Icon className={cn('h-3.5 w-3.5 shrink-0', ICON_COLOR[item.status])} />
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export interface CompletenessItem {
  id: string;
  sectionId: string;
  label: string;
  done: boolean;
  required?: boolean;
}

export function CompletenessCard({ items }: { items: CompletenessItem[] }) {
  const doneCount = items.filter((i) => i.done).length;
  const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

  return (
    <div className="rounded-xl border border-white/12 bg-zinc-950/70 p-4">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
          COMPLETENESS
        </p>
        <span className="font-mono text-xs font-semibold text-zinc-200">{pct}%</span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-emerald-400 transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <ul className="mt-3 space-y-1.5">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() =>
                document.getElementById(item.sectionId)?.scrollIntoView({ behavior: 'smooth' })
              }
              className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-xs text-zinc-300 hover:bg-white/5"
            >
              {item.done ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              ) : (
                <Circle className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              )}
              <span className={cn('truncate', item.done && 'text-zinc-400 line-through')}>
                {item.label}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
