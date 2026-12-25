'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { MeResponse, Role } from '@slotly/contracts';
import {
  Bell,
  ChevronDown,
  HelpCircle,
  Menu,
  X,
} from 'lucide-react';
import { AccountMenu } from '@/features/auth';
import { RoleChip } from './role-chip';
import { NAV_BY_ROLE } from '@/config/nav.config';
import { routes } from '@/config/routes';
import { cn } from '@/shared/lib/cn';

export function TopNav({
  role = 'DESIGNER',
  userName: _userName = '',
  institutionName = '',
  me = null,
}: {
  role?: Role;
  userName?: string;
  institutionName?: string;
  me?: MeResponse | null;
}) {
  const pathname = usePathname();
  const [openMenu, setOpenMenu] = React.useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const entries = NAV_BY_ROLE[role];

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isRouteActive = (href?: string) => {
    if (!href) return false;
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slotly-border bg-slotly-bg/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-5">
          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="rounded-lg p-1.5 text-slotly-textSecondary hover:bg-slotly-elevated hover:text-slotly-textPrimary md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <div className="flex items-center gap-3">
            <Link href="/" className="text-lg font-bold tracking-tight text-slotly-textPrimary">
              slot<span className="text-slotly-yellow">ly</span>
            </Link>
            {role !== 'SUPER_ADMIN' && institutionName ? (
              <>
                <span aria-hidden className="hidden h-4 w-px bg-white/15 sm:inline-block" />
                <Link
                  href={routes.switchInstitution()}
                  title="Switch institution"
                  className="hidden max-w-[180px] truncate text-xs font-medium text-slotly-textSecondary transition hover:text-slotly-textPrimary sm:inline-block"
                >
                  {institutionName}
                </Link>
              </>
            ) : null}
          </div>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            {entries.map((entry) => {
              const hasActiveChild = entry.items?.some((item) => isRouteActive(item.href));
              const active = isRouteActive(entry.href) || Boolean(hasActiveChild);

              return entry.items ? (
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
                    className={cn(
                      'inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slotly-yellow/70',
                      active
                        ? 'bg-slotly-elevated text-slotly-textPrimary'
                        : 'text-slotly-textSecondary hover:bg-slotly-elevated/70 hover:text-slotly-textPrimary',
                    )}
                  >
                    <span>{entry.label}</span>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 transition-transform duration-150',
                        openMenu === entry.label ? 'rotate-180 text-slotly-textPrimary' : 'text-zinc-500',
                      )}
                    />
                  </button>
                  {openMenu === entry.label ? (
                    <div
                      role="menu"
                      className="absolute left-0 top-full mt-1.5 w-72 rounded-xl border border-slotly-border bg-slotly-surface p-1.5 shadow-2xl"
                    >
                      {entry.items.map((item) => {
                        const itemActive = isRouteActive(item.href);
                        return (
                          <Link
                            key={item.label}
                            role="menuitem"
                            href={item.href}
                            onClick={() => setOpenMenu(null)}
                            className={cn(
                              'block rounded-lg px-3 py-2 transition-colors',
                              itemActive
                                ? 'bg-slotly-elevated text-slotly-textPrimary'
                                : 'hover:bg-slotly-elevated/70',
                            )}
                          >
                            <div className="flex items-center justify-between text-sm font-medium text-slotly-textPrimary">
                              <span>{item.label}</span>
                              {itemActive ? (
                                <span className="h-1.5 w-1.5 rounded-full bg-slotly-yellow" />
                              ) : null}
                            </div>
                            <div className="mt-0.5 text-xs text-slotly-textSecondary">
                              {item.description}
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : (
                <Link
                  key={entry.label}
                  href={entry.href ?? '#'}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    active
                      ? 'bg-slotly-elevated text-slotly-textPrimary'
                      : 'text-slotly-textSecondary hover:bg-slotly-elevated/70 hover:text-slotly-textPrimary',
                  )}
                >
                  {entry.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <RoleChip role={role} />

          <Link
            href={routes.notifications()}
            aria-label="Notifications"
            title="Notifications"
            className="rounded-lg p-1.5 text-slotly-textSecondary transition hover:bg-slotly-elevated hover:text-slotly-textPrimary"
          >
            <Bell className="h-4 w-4" />
          </Link>

          <Link
            href={routes.manageRoles()}
            aria-label="Help & permissions"
            title="Help & permissions"
            className="hidden rounded-lg p-1.5 text-slotly-textSecondary transition hover:bg-slotly-elevated hover:text-slotly-textPrimary sm:inline-flex"
          >
            <HelpCircle className="h-4 w-4" />
          </Link>

          <AccountMenu me={me} />
        </div>
      </div>

      {mobileOpen ? (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-slotly-border bg-slotly-surface px-4 py-3 md:hidden"
        >
          <div className="space-y-2">
            {entries.map((entry) =>
              entry.items ? (
                <div key={entry.label} className="space-y-1">
                  <div className="px-2 pt-1 font-mono text-[10px] uppercase tracking-wider text-slotly-textSecondary">
                    {entry.label}
                  </div>
                  {entry.items.map((item) => (
                    <Link
                      key={item.label}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        'block rounded-lg px-2.5 py-2 text-sm',
                        isRouteActive(item.href)
                          ? 'bg-slotly-elevated font-medium text-slotly-textPrimary'
                          : 'text-slotly-textSecondary hover:bg-slotly-elevated/60 hover:text-slotly-textPrimary',
                      )}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              ) : (
                <Link
                  key={entry.label}
                  href={entry.href ?? '#'}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    'block rounded-lg px-2.5 py-2 text-sm font-medium',
                    isRouteActive(entry.href)
                      ? 'bg-slotly-elevated text-slotly-textPrimary'
                      : 'text-slotly-textSecondary hover:bg-slotly-elevated/60 hover:text-slotly-textPrimary',
                  )}
                >
                  {entry.label}
                </Link>
              ),
            )}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
