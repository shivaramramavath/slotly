'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import type { MeResponse, Role } from '@slotly/contracts';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { StatusChip } from '@/components/ui/status-chip';
import { apiFetch } from '@/lib/api-client';

const ROLE_HOME: Record<Role, string> = {
  DESIGNER: '/dashboard',
  FACULTY: '/faculty',
  STUDENT: '/student',
  VIEWER: '/viewer',
  SUPER_ADMIN: '/admin',
};

export default function SwitchInstitutionPage() {
  const router = useRouter();
  const [me, setMe] = React.useState<MeResponse | null>(null);

  React.useEffect(() => {
    apiFetch<MeResponse>('/me')
      .then(setMe)
      .catch(() => router.push('/login'));
  }, [router]);

  async function handleSwitch(institutionId: string, role: Role) {
    await apiFetch('/session/switch', {
      method: 'POST',
      body: { institutionId },
    });
    router.push(ROLE_HOME[role] ?? '/dashboard');
  }

  return (
    <AuthShell>
      <Card className="w-full max-w-2xl">
        <CardContent className="space-y-5 p-6">
          <div>
            <h1 className="text-2xl font-semibold text-zinc-100">Switch institution</h1>
            <p className="mt-1 text-sm text-zinc-400">
              Your role is separate in each institution.
            </p>
          </div>

          <div className="space-y-3">
            {me?.memberships.map((m) => {
              const isCurrent = m.institutionId === me.activeInstitutionId;
              const isSuspended =
                m.status === 'SUSPENDED' || m.institutionStatus === 'SUSPENDED';

              return (
                <div
                  key={m.membershipId}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-zinc-950/60 p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 font-mono text-xs text-zinc-200">
                      {m.institutionShortCode}
                    </span>
                    <div className="space-y-1">
                      <div className="font-medium text-zinc-100">{m.institutionName}</div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-zinc-300">
                          {m.role}
                        </span>
                        {m.isOwner ? (
                          <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-zinc-300">
                            Owner
                          </span>
                        ) : null}
                        <StatusChip
                          tone={
                            isSuspended
                              ? 'error'
                              : m.status === 'INVITED'
                                ? 'info'
                                : 'success'
                          }
                          label={isSuspended ? 'SUSPENDED' : m.status}
                        />
                      </div>
                      {isSuspended ? (
                        <p className="text-xs text-zinc-400">
                          Access suspended. Contact the institution.
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div>
                    {isCurrent ? (
                      <span className="rounded-full border border-white/20 px-3 py-1 text-xs text-zinc-200">
                        Current
                      </span>
                    ) : isSuspended ? (
                      <Button variant="secondary" size="sm" disabled>
                        Unavailable
                      </Button>
                    ) : m.status === 'INVITED' ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleSwitch(m.institutionId, m.role)}
                      >
                        Accept
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleSwitch(m.institutionId, m.role)}
                      >
                        Switch
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-xs text-zinc-500">
            Switching loads that institution&apos;s dashboard and permissions. Projects, resources
            and timetables are never mixed between institutions.
          </p>
        </CardContent>
      </Card>
    </AuthShell>
  );
}
