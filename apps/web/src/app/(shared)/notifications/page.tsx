'use client';

import * as React from 'react';
import { clientEnv } from '@/config/env';
import Link from 'next/link';
import { io } from 'socket.io-client';
import type { NotificationFilter } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { apiFetch } from '@/shared/api/api-client';

interface NotificationDto {
  _id: string;
  type: string;
  category: string;
  title: string;
  body: string;
  href?: string;
  readAt: string | null;
  createdAt: string;
}

interface AvailabilityReqDto {
  _id: string;
  facultyName: string;
  unavailableCells: Array<{ day: string; period: number }>;
  reason: string;
  impactSummary: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
}

export default function NotificationsPage() {
  const [filter, setFilter] = React.useState<NotificationFilter>('all');
  const [items, setItems] = React.useState<NotificationDto[]>([]);
  const [availReqs, setAvailReqs] = React.useState<AvailabilityReqDto[]>([]);

  const load = React.useCallback(() => {
    apiFetch<NotificationDto[]>(`/notifications?filter=${filter}`)
      .then(setItems)
      .catch(() => undefined);
    apiFetch<AvailabilityReqDto[]>('/availability-requests')
      .then(setAvailReqs)
      .catch(() => undefined);
  }, [filter]);

  React.useEffect(() => {
    load();
    const apiBase = clientEnv.apiUrl;
    const sock = io(`${apiBase}/user`, { withCredentials: true });
    sock.on('notif:new', () => load());
    return () => {
      sock.disconnect();
    };
  }, [load]);

  const markAll = async () => {
    await apiFetch('/notifications/read-all', { method: 'POST' });
    load();
  };

  const decideReq = async (id: string, decision: 'ACCEPT' | 'DECLINE') => {
    await apiFetch(`/availability-requests/${id}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
    load();
  };

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="INBOX"
          title="Notifications"
          description="Updates on generations, publishing, workload alerts, and availability requests."
          actions={
            <Button variant="secondary" onClick={() => void markAll()}>
              Mark all read
            </Button>
          }
        />

        <div className="flex flex-wrap gap-2">
          {(['all', 'publishing', 'generation', 'workload', 'unread'] as NotificationFilter[]).map(
            (f) => (
              <Button
                key={f}
                variant={filter === f ? 'primary' : 'secondary'}
                onClick={() => setFilter(f)}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </Button>
            ),
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader title="Activity feed" />
            <CardContent className="space-y-3 text-sm">
              {items.map((n) => (
                <div
                  key={n._id}
                  className={`flex items-start justify-between gap-4 border-b border-white/5 pb-3 last:border-none ${
                    n.readAt ? 'opacity-70' : ''
                  }`}
                >
                  <div>
                    <p className="font-medium text-zinc-100">
                      {!n.readAt ? <span className="mr-1.5 text-sky-400">●</span> : null}
                      {n.title}
                    </p>
                    <p className="text-xs text-zinc-400">{n.body}</p>
                    <p className="mono-label mt-1 text-[10px] text-zinc-500">
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {n.href ? (
                      <Link href={n.href}>
                        <Button variant="secondary">Open</Button>
                      </Link>
                    ) : null}
                    {!n.readAt ? (
                      <Button
                        variant="secondary"
                        onClick={async () => {
                          await apiFetch(`/notifications/${n._id}/read`, { method: 'POST' });
                          load();
                        }}
                      >
                        Read
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
              {items.length === 0 ? (
                <p className="text-xs text-zinc-500">No notifications in this filter.</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="Faculty availability requests"
              subtitle="Accept updates future availability and flags drafts. Published timetables stay untouched."
            />
            <CardContent className="space-y-4 text-xs">
              {availReqs.map((r) => (
                <div key={r._id} className="space-y-2 border-b border-white/5 pb-3 last:border-none">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-zinc-100">{r.facultyName}</span>
                    <StatusChip
                      tone={
                        r.status === 'ACCEPTED'
                          ? 'success'
                          : r.status === 'DECLINED'
                            ? 'error'
                            : 'warning'
                      }
                      label={r.status}
                    />
                  </div>
                  <p className="text-zinc-300">{r.reason}</p>
                  <p className="text-zinc-400">
                    Slots: {r.unavailableCells.map((c) => `${c.day} P${c.period}`).join(', ')}
                  </p>
                  <p className="text-amber-300">{r.impactSummary}</p>
                  {r.status === 'PENDING' ? (
                    <div className="flex gap-2 pt-1">
                      <Button variant="primary" onClick={() => void decideReq(r._id, 'ACCEPT')}>
                        Accept
                      </Button>
                      <Button variant="secondary" onClick={() => void decideReq(r._id, 'DECLINE')}>
                        Decline
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
              {availReqs.length === 0 ? (
                <p className="text-zinc-500">No availability requests.</p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
