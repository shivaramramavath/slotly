'use client';

import * as React from 'react';
import { clientEnv } from '@/config/env';
import { useParams } from 'next/navigation';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';

interface PublicTimetableDto {
  projectName: string;
  term: string;
  versionLabel: string;
  versionNumber: number;
  cells: Array<{
    sectionId: string;
    day: string;
    period: number;
    subjectId: string;
    facultyId: string;
    roomId: string;
  }>;
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PERIODS = [1, 2, 3, 4, 5, 6];

export default function PublicTimetablePage() {
  const params = useParams<{ token: string }>();
  const [data, setData] = React.useState<PublicTimetableDto | null>(null);
  const [error, setError] = React.useState(false);

  React.useEffect(() => {
    const apiBase = clientEnv.apiUrl;
    fetch(`${apiBase}/public/timetables/${params.token}`)
      .then((r) => {
        if (!r.ok) throw new Error('Not found');
        return r.json() as Promise<PublicTimetableDto>;
      })
      .then(setData)
      .catch(() => setError(true));
  }, [params.token]);

  return (
    <div className="min-h-screen bg-slotly-bg px-4 py-10 text-zinc-100 sm:px-6">
      <main className="mx-auto max-w-6xl space-y-6">
        {error ? (
          <Card>
            <CardContent className="p-6 text-sm text-red-300">
              This public timetable link is invalid or has been revoked.
            </CardContent>
          </Card>
        ) : !data ? (
          <p className="text-sm text-zinc-400">Loading timetable...</p>
        ) : (
          <>
            <PageHeader
              eyebrow={`PUBLIC TIMETABLE · ${data.term.toUpperCase()} · V${data.versionNumber}`}
              title={data.projectName}
              actions={<StatusChip tone="neutral" label="Read-only" />}
            />
            <Card>
              <CardHeader title={data.versionLabel} />
              <CardContent className="overflow-x-auto">
                <div className="min-w-[640px] space-y-2">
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
                        const cell = data.cells.find((c) => c.day === d && c.period === p);
                        return (
                          <div
                            key={`${d}-${p}`}
                            className="min-h-[54px] rounded border border-white/10 bg-zinc-900/60 p-2 text-xs"
                          >
                            {cell ? (
                              <>
                                <p className="font-medium text-zinc-100">{cell.subjectId}</p>
                                <p className="text-[11px] text-zinc-400">
                                  {cell.facultyId} · {cell.roomId}
                                </p>
                              </>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
