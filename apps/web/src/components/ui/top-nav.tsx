'use client';

import * as React from 'react';
import Link from 'next/link';
import type { Role } from '@slotly/contracts';
import { ChevronDown } from 'lucide-react';
import { AccountMenu } from '../auth/account-menu';
import { RoleChip } from './role-chip';
import { NAV_BY_ROLE } from '@/config/nav.config';

export function TopNav({
  role = 'DESIGNER',
  userName: _userName = '',
  institutionName = '',
}: {
  role?: Role;
  userName?: string;
  institutionName?: string;
}) {
  const [openMenu, setOpenMenu] = React.useState<string | null>(null);
  const entries = NAV_BY_ROLE[role];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-slotly-bg/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-lg font-bold tracking-tight text-white">
            slot<span className="text-slotly-yellow">ly</span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            {entries.map((entry) =>
              entry.items ? (
                <div
                  key={entry.label}
                  className="relative"
                  onMouseLeave={() => setOpenMenu(null)}
                >
                  <button
                    type="button"
                    aria-expanded={openMenu === entry.label}
                    onClick={() =>
                      setOpenMenu((prev) => (prev === entry.label ? null : entry.label))
                    }
                    className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm text-zinc-300 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60"
                  >
                    <span>{entry.label}</span>
                    <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
                  </button>
                  {openMenu === entry.label ? (
                    <div className="absolute left-0 top-full mt-1 w-72 rounded-xl border border-white/15 bg-slotly-surface p-2 shadow-2xl">
                      {entry.items.map((item) => (
                        <Link
                          key={item.label}
                          href={item.href}
                          onClick={() => setOpenMenu(null)}
                          className="block rounded-lg px-3 py-2 hover:bg-white/5"
                        >
                          <div className="text-sm font-medium text-zinc-100">{item.label}</div>
                          <div className="mt-0.5 text-xs text-zinc-400">{item.description}</div>
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <Link
                  key={entry.label}
                  href={entry.href ?? '#'}
                  className="rounded-lg px-3 py-1.5 text-sm text-zinc-300 hover:bg-white/5 hover:text-white"
                >
                  {entry.label}
                </Link>
              ),
            )}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {role !== 'SUPER_ADMIN' ? (
            <span className="hidden text-xs text-zinc-400 sm:inline">{institutionName}</span>
          ) : null}
          <RoleChip role={role} />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
