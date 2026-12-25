'use client';

import * as React from 'react';
import { io } from 'socket.io-client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { apiFetch } from '@/shared/api/api-client';
import { clientEnv } from '@/config/env';

interface LiveCell {
  sectionId: string;
  sectionName: string;
  day: string;
  period: number;
  subjectName: string;
  roomName: string;
}

interface FacultyLiveDto {
  facultyName: string | null;
  maxPeriods: number;
  versionNumber: number;
  cells: LiveCell[];
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PERIODS = [1, 2, 3, 4, 5, 6];

export default function FacultyHomePage() {
  const [data, setData] = React.useState<FacultyLiveDto | null>(null);

  const load = React.useCallback(() => {
    apiFetch<FacultyLiveDto>('/live/faculty').then(setData).catch(() => undefined);
  }, []);

  React.useEffect(() => {
    load();
    const apiBase = clientEnv.apiUrl;
    const sock = io(`${apiBase}/live`, { withCredentials: true });
    sock.on('pub:updated', () => load());
    return () => {
      sock.disconnect();
    };
  }, [load]);

  const cells = data?.cells ?? [];
  const sectionCount = new Set(cells.map((c) => c.sectionId)).size;

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="FACULTY" userName={data?.facultyName ?? 'Faculty'} />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="HOME"
          title={`Good morning${data?.facultyName ? `, ${data.facultyName}` : ''}.`}
          description={
            data?.versionNumber
              ? `Published timetable v${data.versionNumber}`
              : 'No published timetable yet.'
          }
          actions={
            <Button variant="secondary" onClick={() => window.print()}>
              Download PDF
            </Button>
          }
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">WEEKLY LOAD</p>
              <p className="mt-1 text-2xl font-semibold text-zinc-100">
                {cells.length} / {data?.maxPeriods ?? 20}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">SECTIONS</p>
              <p className="mt-1 text-2xl font-semibold text-zinc-100">{sectionCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="mono-label text-zinc-500">FREE PERIODS</p>
              <p className="mt-1 text-2xl font-semibold text-zinc-100">
                {Math.max(0, 36 - cells.length)}
              </p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader title="My timetable" subtitle="All my classes across the institute" />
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
                    const cell = cells.find((c) => c.day === d && c.period === p);
                    return (
                      <div
                        key={`${d}-${p}`}
                        className="min-h-[54px] rounded border border-white/10 bg-zinc-900/60 p-2 text-xs"
                      >
                        {cell ? (
                          <>
                            <p className="font-medium text-zinc-100">{cell.subjectName}</p>
                            <p className="text-[11px] text-zinc-400">
                              {cell.sectionName} · {cell.roomName}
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
      </main>
    </div>
  );
}
