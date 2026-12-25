'use client';

import * as React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { apiFetch } from '@/shared/api/api-client';
import { clientEnv } from '@/config/env';

interface ReportsDto {
  generatedAt: string;
  reports: Array<{ key: string; title: string; description: string }>;
}

export default function AnalyticsReportsPage() {
  const [data, setData] = React.useState<ReportsDto | null>(null);
  const apiBase = clientEnv.apiUrl;

  React.useEffect(() => {
    apiFetch<ReportsDto>('/analytics/reports').then(setData).catch(() => undefined);
  }, []);

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="ANALYTICS / REPORTS"
          title="Reports"
          description={
            data ? `Generated ${new Date(data.generatedAt).toLocaleString()}` : 'Loading reports...'
          }
          actions={
            <Link href="/analytics">
              <Button variant="secondary">Back to insights</Button>
            </Link>
          }
        />

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(data?.reports ?? []).map((rep) => (
            <Card key={rep.key}>
              <CardContent className="space-y-4 p-5 text-sm">
                <div>
                  <h3 className="font-semibold text-zinc-100">{rep.title}</h3>
                  <p className="mt-1 text-xs text-zinc-400">{rep.description}</p>
                </div>
                <div className="flex gap-2">
                  <a href={`${apiBase}/analytics/reports/${rep.key}/export`}>
                    <Button variant="secondary">Export Excel</Button>
                  </a>
                  <Button variant="secondary" onClick={() => window.print()}>
                    Export PDF
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
