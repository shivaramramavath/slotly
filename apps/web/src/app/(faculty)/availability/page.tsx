'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { apiFetch } from '@/shared/api/api-client';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PERIODS = [1, 2, 3, 4, 5, 6];

interface MyRequestDto {
  _id: string;
  unavailableCells: Array<{ day: string; period: number }>;
  reason: string;
  impactSummary: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  decisionReason?: string;
}

export default function FacultyAvailabilityPage() {
  const [selected, setSelected] = React.useState<Array<{ day: string; period: number }>>([]);
  const [reason, setReason] = React.useState('');
  const [history, setHistory] = React.useState<MyRequestDto[]>([]);
  const [msg, setMsg] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    apiFetch<MyRequestDto[]>('/availability-requests/mine')
      .then(setHistory)
      .catch(() => undefined);
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const toggleSlot = (day: string, period: number) => {
    setSelected((prev) => {
      const exists = prev.some((s) => s.day === day && s.period === period);
      return exists
        ? prev.filter((s) => !(s.day === day && s.period === period))
        : [...prev, { day, period }];
    });
  };

  const submit = async () => {
    setMsg(null);
    await apiFetch('/availability-requests', {
      method: 'POST',
      body: JSON.stringify({ unavailableCells: selected, reason }),
    });
    setSelected([]);
    setReason('');
    setMsg('Availability change request submitted for Designer review.');
    load();
  };

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="FACULTY" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="AVAILABILITY"
          title="Request availability change"
          description="Select periods you are unavailable to teach. Published timetables are not altered automatically."
        />

        {msg ? (
          <div className="rounded border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-200">
            {msg}
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <Card>
            <CardHeader title="Select unavailable periods" />
            <CardContent className="space-y-4">
              <div className="overflow-x-auto">
                <div className="min-w-[520px] space-y-2">
                  <div className="grid grid-cols-[60px_repeat(6,1fr)] gap-2 text-[11px] uppercase text-zinc-500">
                    <span />
                    {DAYS.map((d) => (
                      <span key={d}>{d}</span>
                    ))}
                  </div>
                  {PERIODS.map((p) => (
                    <div key={p} className="grid grid-cols-[60px_repeat(6,1fr)] gap-2">
                      <span className="mono-label flex items-center text-zinc-400">P{p}</span>
                      {DAYS.map((d) => {
                        const isSel = selected.some((s) => s.day === d && s.period === p);
                        return (
                          <button
                            key={`${d}-${p}`}
                            type="button"
                            onClick={() => toggleSlot(d, p)}
                            className={`h-10 rounded border text-xs transition ${
                              isSel
                                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                                : 'border-white/10 bg-zinc-900/50 text-zinc-400 hover:border-white/25'
                            }`}
                          >
                            {isSel ? 'Unavailable' : 'Free'}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="mono-label text-zinc-400">REASON</label>
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Department research seminar / medical leave"
                  className="w-full rounded border border-white/15 bg-black px-3 py-2 text-sm text-zinc-100"
                />
              </div>

              <Button
                variant="primary"
                disabled={selected.length === 0 || reason.trim().length < 3}
                onClick={() => void submit()}
              >
                Submit request ({selected.length} slot{selected.length === 1 ? '' : 's'})
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="My requests" />
            <CardContent className="space-y-3 text-xs">
              {history.map((h) => (
                <div key={h._id} className="space-y-1 border-b border-white/5 pb-3 last:border-none">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-zinc-100">
                      {h.unavailableCells.map((c) => `${c.day} P${c.period}`).join(', ')}
                    </span>
                    <StatusChip
                      tone={
                        h.status === 'ACCEPTED'
                          ? 'success'
                          : h.status === 'DECLINED'
                            ? 'error'
                            : 'warning'
                      }
                      label={h.status}
                    />
                  </div>
                  <p className="text-zinc-300">{h.reason}</p>
                  <p className="text-zinc-500">{h.impactSummary}</p>
                  {h.decisionReason ? (
                    <p className="text-zinc-400">Decision: {h.decisionReason}</p>
                  ) : null}
                </div>
              ))}
              {history.length === 0 ? (
                <p className="text-zinc-500">No requests submitted yet.</p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
