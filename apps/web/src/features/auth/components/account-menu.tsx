'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MeResponse } from '@slotly/contracts';
import { ChevronRight } from 'lucide-react';
import { apiFetch } from '@/shared/api/api-client';
import { Avatar } from '@/components/ui/avatar';

export function AccountMenu({ me }: { me?: MeResponse | null }) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();

  const fullName = me?.user.fullName ?? '';
  const email = me?.user.email ?? '';
  const activeMembership = me?.memberships.find(
    (m) => m.institutionId === me.activeInstitutionId,
  );
  const instName = activeMembership?.institutionName ?? '';
  const instCode = activeMembership?.institutionShortCode ?? '';
  const roleLabel = activeMembership?.role ?? me?.activeRole ?? 'DESIGNER';
  const isOwner = activeMembership?.isOwner ?? false;
  const instCount = me?.memberships.length ?? 0;

  async function handleLogout() {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setOpen(false);
    router.push('/login');
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Open account menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/70"
      >
        <Avatar name={fullName} />
      </button>

      {open ? (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 rounded-xl border border-white/15 bg-slotly-surface p-3 shadow-2xl">
          <div className="flex items-center gap-3 px-2 py-2">
            <Avatar name={fullName} className="h-10 w-10" />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-zinc-100">{fullName}</div>
              <div className="truncate text-xs text-zinc-400">{email}</div>
            </div>
          </div>

          {activeMembership ? (
            <div className="mt-2 rounded-xl border border-white/10 bg-zinc-950/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 font-mono text-xs text-zinc-200">
                    {instCode}
                  </span>
                  <div>
                    <div className="text-sm font-medium text-zinc-100">{instName}</div>
                    <div className="mono-label">CURRENT INSTITUTION</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-zinc-200">
                    {roleLabel === 'DESIGNER' ? 'Designer' : roleLabel}
                  </span>
                  {isOwner ? (
                    <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-zinc-300">
                      Owner
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          <div className="mt-3 space-y-1">
            <p className="mono-label px-2 py-1">PERSONAL</p>
            <Link
              href="/settings/profile"
              onClick={() => setOpen(false)}
              className="block rounded-lg px-2 py-1.5 text-sm text-zinc-200 hover:bg-white/5"
            >
              Profile
            </Link>
            <Link
              href="/settings/security"
              onClick={() => setOpen(false)}
              className="block rounded-lg px-2 py-1.5 text-sm text-zinc-200 hover:bg-white/5"
            >
              Security
            </Link>
            <Link
              href="/settings/notifications"
              onClick={() => setOpen(false)}
              className="block rounded-lg px-2 py-1.5 text-sm text-zinc-200 hover:bg-white/5"
            >
              Notifications
            </Link>
          </div>

          <div className="mt-3 space-y-1">
            <p className="mono-label px-2 py-1">INSTITUTION</p>
            <Link
              href="/dashboard"
              onClick={() => setOpen(false)}
              className="block rounded-lg px-2 py-1.5 text-sm text-zinc-200 hover:bg-white/5"
            >
              Institution settings
            </Link>
            <Link
              href="/switch-institution"
              onClick={() => setOpen(false)}
              className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm text-zinc-200 hover:bg-white/5"
            >
              <span>Switch institution</span>
              <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                {instCount} <ChevronRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          </div>

          <div className="mt-3 border-t border-white/10 pt-2">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="block rounded-lg px-2 py-1.5 text-sm text-zinc-300 hover:bg-white/5"
            >
              Notifications
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="block w-full rounded-lg px-2 py-1.5 text-left text-sm text-amber-400 hover:bg-white/5"
            >
              Log out
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
