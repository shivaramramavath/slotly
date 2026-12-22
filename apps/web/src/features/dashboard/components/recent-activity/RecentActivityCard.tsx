'use client';

import * as React from 'react';
import Link from 'next/link';
import { Activity, BookOpen, CalendarCheck, DoorOpen, Layers, Users } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { routes } from '@/config/routes';
import { formatRelativeDate } from '@/shared/lib/date';
import { CardSkeleton } from '@/shared/ui/skeletons';
import type { DashboardDto } from '../../api/dashboard.api';

function getActivityIcon(targetType: string) {
  const t = targetType.toLowerCase();
  if (t.includes('faculty') || t.includes('user')) return Users;
  if (t.includes('room')) return DoorOpen;
  if (t.includes('subject')) return BookOpen;
  if (t.includes('blueprint')) return Layers;
  if (t.includes('timetable') || t.includes('version')) return CalendarCheck;
  return Activity;
}

export interface RecentActivityCardProps {
  items: DashboardDto['recentActivity'];
  loading: boolean;
}

export function RecentActivityCard({ items, loading }: RecentActivityCardProps) {
  if (loading) {
    return <CardSkeleton />;
  }

  return (
    <Card className="border-slotly-border bg-slotly-surface">
      <CardHeader className="flex flex-row items-center justify-between border-b border-slotly-border pb-4">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-slotly-textSecondary">
            AUDIT TIMELINE
          </span>
          <h2 className="text-base font-semibold text-slotly-textPrimary">Recent activity</h2>
        </div>
        <Link
          href={routes.manageAudit()}
          className="text-xs font-medium text-slotly-textSecondary transition hover:text-slotly-textPrimary"
        >
          View all →
        </Link>
      </CardHeader>

      <CardContent className="pt-4">
        {items.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slotly-border bg-slotly-bg/50 py-6 text-center text-xs text-slotly-textSecondary">
            No recent configuration or publish events recorded yet.
          </div>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => {
              const Icon = getActivityIcon(item.targetType);
              return (
                <li key={item.id} className="flex items-start justify-between gap-3 text-xs">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slotly-border bg-slotly-bg text-slotly-textSecondary">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-200">
                        {item.action.replace(/\./g, ' · ')}
                      </p>
                      <p className="truncate text-[11px] text-slotly-textSecondary">
                        {item.targetLabel ?? item.targetType}
                        {item.actorName ? ` · by ${item.actorName}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-slotly-textSecondary">
                    {formatRelativeDate(item.createdAt)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
