'use client';

import * as React from 'react';
import { io } from 'socket.io-client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { apiFetch } from '@/shared/api/api-client';
import { clientEnv } from '@/config/env';

interface StudentLiveDto {
  sectionId: string | null;
  projects: Array<{
    projectId: string;
    projectName: string;
    term: string;
    versionNumber: number;
    cells: Array<{
      day: string;
      period: number;
      subjectName: string;
      subjectCode: string;
      facultyName: string;
      roomName: string;
    }>;
  }>;
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PERIODS = [1, 2, 3, 4, 5, 6];

export default function StudentHomePage() {
  const [data, setData] = React.useState<StudentLiveDto | null>(null);

  const load = React.useCallback(() => {
    apiFetch<StudentLiveDto>('/live/student').then(setData).catch(() => undefined);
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

  const active = data?.projects[0] ?? null;

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="STUDENT" userName="Student" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="HOME"
          title="My section timetable"
          description={
            active
              ? `${active.projectName} · timetable v${active.versionNumber} published`
              : 'No published timetable yet.'
          }
          actions={
            <Button variant="secondary" onClick={() => window.print()}>
              Download PDF
            </Button>
          }
        />

        <Card>
          <CardHeader title="This week" />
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
                    const cell = active?.cells.find((c) => c.day === d && c.period === p);
                    return (
                      <div
                        key={`${d}-${p}`}
                        className="min-h-[54px] rounded border border-white/10 bg-zinc-900/60 p-2 text-xs"
                      >
                        {cell ? (
                          <>
                            <p className="font-medium text-zinc-100">{cell.subjectName}</p>
                            <p className="text-[11px] text-zinc-400">
                              {cell.facultyName} · {cell.roomName}
                            </p>
                          </>
                        ) : (
                          <span className="mono-label text-[10px] text-zinc-600">Free</span>
                        )}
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
