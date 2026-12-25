'use client';

import * as React from 'react';
import Link from 'next/link';
import type { ResourceKind } from '@slotly/contracts';
import { PageHeader } from '@/components/ui/page-header';
import { cn } from '@/shared/lib/cn';
import { StatusBanner } from '@/shared/ui/form-section';
import {
  CompletenessCard,
  SectionNav,
  type CompletenessItem,
  type SectionNavItem,
} from '@/shared/ui/section-nav';

const KIND_TABS: Array<{ kind: ResourceKind; label: string; plural: string; title: string }> = [
  { kind: 'faculty', label: 'Faculty', plural: 'Faculty', title: 'Add faculty' },
  { kind: 'subject', label: 'Subject', plural: 'Subjects', title: 'Add subject' },
  { kind: 'room', label: 'Room', plural: 'Rooms', title: 'Add room' },
];

export interface ErrorSummaryItem {
  field: string;
  message: string;
  onFocus: () => void;
}

export interface ResourceFormLayoutProps {
  kind: ResourceKind;
  onKindChange?: (next: ResourceKind) => void;
  title?: string;
  description?: string;
  sections: SectionNavItem[];
  completeness: CompletenessItem[];
  summary: React.ReactNode;
  errorSummary?: ErrorSummaryItem[];
  formError?: string | null;
  children: React.ReactNode;
}

export function ResourceFormLayout({
  kind,
  onKindChange,
  title,
  description,
  sections,
  completeness,
  summary,
  errorSummary = [],
  formError,
  children,
}: ResourceFormLayoutProps) {
  const activeMeta = KIND_TABS.find((t) => t.kind === kind) ?? KIND_TABS[0]!;

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 pb-28 pt-6 sm:px-6">
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-2 text-xs text-zinc-400"
      >
        <Link href="/setup/structure" className="hover:text-zinc-100">
          Setup
        </Link>
        <span aria-hidden="true">/</span>
        <Link href="/resources" className="hover:text-zinc-100">
          Resource library
        </Link>
        <span aria-hidden="true">/</span>
        <Link href={`/resources?kind=${kind}`} className="hover:text-zinc-100">
          {activeMeta.plural}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-100">{title ?? activeMeta.title}</span>
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader
          title={title ?? activeMeta.title}
          description={
            description ?? 'Create a reusable, institution-scoped resource record.'
          }
        />

        {onKindChange ? (
          <div
            role="tablist"
            aria-label="Resource type"
            className="inline-flex rounded-lg border border-white/15 bg-zinc-950 p-1"
          >
            {KIND_TABS.map((t) => {
              const active = kind === t.kind;
              return (
                <button
                  key={t.kind}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onKindChange(t.kind)}
                  className={cn(
                    'rounded-md px-4 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40',
                    active
                      ? 'border border-white/20 bg-zinc-800 text-zinc-100 shadow-sm'
                      : 'border border-transparent text-zinc-400 hover:text-zinc-200',
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* 3-column desktop, 2-column tablet, 1-column mobile */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)_280px]">
        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <SectionNav items={sections} />
          <div className="hidden lg:block">
            <CompletenessCard items={completeness} />
          </div>
        </aside>

        <div className="min-w-0 space-y-6">
          {formError ? <StatusBanner tone="error" message={formError} /> : null}

          {errorSummary.length > 0 ? (
            <StatusBanner
              tone="error"
              title={`Fix ${errorSummary.length} field error(s) before saving`}
              message="Select any item below to jump directly to that field."
            >
              <ul className="mt-1.5 flex flex-wrap gap-2">
                {errorSummary.map((item) => (
                  <li key={item.field}>
                    <button
                      type="button"
                      onClick={item.onFocus}
                      className="rounded border border-red-400/40 bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-200 hover:bg-red-500/25"
                    >
                      {item.message}
                    </button>
                  </li>
                ))}
              </ul>
            </StatusBanner>
          ) : null}

          {children}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">{summary}</aside>
      </div>
    </main>
  );
}
