'use client';

import * as React from 'react';
import Link from 'next/link';
import { BookOpen, DoorOpen, FolderPlus, Layers, Play, Users } from 'lucide-react';
import { routes } from '@/config/routes';

export interface QuickActionsBarProps {
  currentProjectId?: string;
}

export function QuickActionsBar({ currentProjectId }: QuickActionsBarProps) {
  const actions = [
    { label: 'Create project', href: routes.projectNew(), icon: FolderPlus },
    { label: 'Import faculty', href: `${routes.resourceImport()}?kind=faculty`, icon: Users },
    { label: 'Import subjects', href: `${routes.resourceImport()}?kind=subjects`, icon: BookOpen },
    { label: 'Import rooms', href: `${routes.resourceImport()}?kind=rooms`, icon: DoorOpen },
    {
      label: 'Open blueprint',
      href: currentProjectId ? routes.project(currentProjectId).canvas() : routes.projects(),
      icon: Layers,
    },
    {
      label: 'Generate timetable',
      href: currentProjectId ? routes.project(currentProjectId).generate() : routes.projects(),
      icon: Play,
    },
  ];

  return (
    <section aria-label="Quick actions" className="flex flex-wrap items-center gap-2">
      <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-slotly-textSecondary">
        QUICK ACTIONS
      </span>
      {actions.map((act) => {
        const Icon = act.icon;
        return (
          <Link
            key={act.label}
            href={act.href}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slotly-border bg-slotly-surface px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/25 hover:bg-slotly-elevated hover:text-slotly-textPrimary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slotly-yellow/70"
          >
            <Icon className="h-3.5 w-3.5 text-slotly-textSecondary" />
            <span>{act.label}</span>
          </Link>
        );
      })}
    </section>
  );
}
