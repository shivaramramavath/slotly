'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';

export default function AdvancedSettingsPage() {
  const params = useParams<{ id: string }>();

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="TIMETABLES / BLUEPRINT / ADVANCED"
          title="Advanced settings"
          description="Default settings work for most timetables. Open Advanced Settings only when you need additional control."
          actions={
            <Link href={`/projects/${params.id}/blueprint`}>
              <Button variant="secondary">Back to Blueprint</Button>
            </Link>
          }
        />

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <span className="mono-label">HARD CONSTRAINTS</span>
            </CardHeader>
            <CardContent className="p-5 text-sm text-zinc-400">
              Must never be broken. A timetable that breaks one is invalid.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <span className="mono-label">SOFT PREFERENCES</span>
            </CardHeader>
            <CardContent className="p-5 text-sm text-zinc-400">
              Preferences that improve quality. They can be unmet if needed.
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
