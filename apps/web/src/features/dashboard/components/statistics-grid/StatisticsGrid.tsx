'use client';

import * as React from 'react';
import Link from 'next/link';
import { BookOpen, DoorOpen, Layers, Users } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { routes } from '@/config/routes';
import { StatCardSkeleton } from '@/shared/ui/skeletons';
import type { DashboardDto } from '../../api/dashboard.api';

export interface StatisticsGridProps {
  counts: DashboardDto['counts'] | null;
  subjectDistribution?: DashboardDto['subjectDistribution'];
  roomCountDetail?: number;
  loading: boolean;
}

export function StatisticsGrid({
  counts,
  subjectDistribution,
  loading,
}: StatisticsGridProps) {
  if (loading) {
    return (
      <section aria-label="Institution statistics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <StatCardSkeleton key={i} />
        ))}
      </section>
    );
  }

  const cards = [
    {
      label: 'TOTAL FACULTY',
      value: counts?.faculty ?? 0,
      sub: 'Active teaching staff',
      href: routes.resources(),
      icon: Users,
    },
    {
      label: 'TOTAL SUBJECTS',
      value: counts?.subjects ?? 0,
      sub: subjectDistribution
        ? `${subjectDistribution.theoryCount} theory · ${subjectDistribution.labCount} lab`
        : 'Curriculum courses',
      href: routes.resources(),
      icon: BookOpen,
    },
    {
      label: 'TOTAL ROOMS',
      value: counts?.rooms ?? 0,
      sub: 'Classrooms & labs',
      href: routes.resources(),
      icon: DoorOpen,
    },
    {
      label: 'TOTAL SECTIONS',
      value: counts?.sections ?? 0,
      sub: 'Scheduled student groups',
      href: routes.setupStructure(),
      icon: Layers,
    },
  ];

  return (
    <section aria-label="Institution statistics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((item) => {
        const Icon = item.icon;
        return (
          <Link key={item.label} href={item.href} className="group block">
            <Card className="border-slotly-border bg-slotly-surface transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-white/25 group-hover:bg-slotly-elevated">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slotly-textSecondary">
                    {item.label}
                  </span>
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-slotly-border bg-slotly-bg text-slotly-textSecondary transition-colors group-hover:text-slotly-textPrimary">
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                </div>
                <p className="mt-2.5 text-3xl font-semibold tracking-tight text-slotly-textPrimary">
                  {item.value}
                </p>
                <p className="mt-1 text-xs text-slotly-textSecondary">{item.sub}</p>
              </CardContent>
            </Card>
          </Link>
        );
      })}
    </section>
  );
}
