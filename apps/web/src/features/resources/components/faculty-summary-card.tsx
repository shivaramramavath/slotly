'use client';

import * as React from 'react';
import { BookOpen, Clock, Mail, ShieldCheck, User } from 'lucide-react';

interface FacultySummaryCardProps {
  facultyId: string;
  name: string;
  department: string;
  designation: string;
  qualifiedCount: number;
  minPeriods?: number;
  maxPeriods?: number;
  availableCount: number;
  totalSlots: number;
  sendInvite: boolean;
  email: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FA';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function FacultySummaryCard({
  facultyId,
  name,
  department,
  designation,
  qualifiedCount,
  minPeriods,
  maxPeriods,
  availableCount,
  totalSlots,
  sendInvite,
  email,
}: FacultySummaryCardProps) {
  const availPct = totalSlots > 0 ? Math.round((availableCount / totalSlots) * 100) : 100;
  const initials = getInitials(name);

  return (
    <div className="rounded-xl border border-white/12 bg-zinc-950/70 p-4">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
        <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
          LIVE SUMMARY
        </span>
        <span className="rounded-full border border-white/15 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
          Not yet saved
        </span>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-zinc-900 font-mono text-xs font-semibold text-zinc-200">
          {name.trim() ? initials : <User className="h-4 w-4 text-zinc-500" />}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-zinc-100">
            {name.trim() || 'Unnamed faculty'}
          </p>
          <p className="truncate font-mono text-[11px] text-zinc-400">
            {facultyId.trim() || 'No ID yet'}
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-2.5 border-t border-white/10 pt-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-zinc-400">Department</span>
          <span className="truncate font-medium text-zinc-200">
            {department.trim() || 'Unselected'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-zinc-400">Designation</span>
          <span className="truncate font-medium text-zinc-200">
            {designation.trim() || 'Unselected'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-zinc-400">
            <BookOpen className="h-3.5 w-3.5" />
            Qualified subjects
          </span>
          <span className="font-mono font-semibold text-zinc-100">{qualifiedCount}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-zinc-400">
            <Clock className="h-3.5 w-3.5" />
            Workload / wk
          </span>
          <span className="font-mono text-zinc-200">
            {minPeriods ?? 0}–{maxPeriods ?? 0} periods
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-zinc-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            Availability
          </span>
          <span className="font-mono text-zinc-200">{availPct}%</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-zinc-400">
            <Mail className="h-3.5 w-3.5" />
            Login invite
          </span>
          <span className="text-zinc-200">
            {sendInvite && email.trim() ? 'Will send' : 'Disabled'}
          </span>
        </div>
      </div>
    </div>
  );
}
