'use client';

import * as React from 'react';
import Link from 'next/link';
import type { ImportMode, ResourceKind } from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { apiFetch } from '@/lib/api-client';

interface StagedJob {
  _id: string;
  headers: string[];
  counts: {
    total: number;
    ready: number;
    warning: number;
    error: number;
    duplicate: number;
    imported: number;
    updated: number;
    skipped: number;
    failed: number;
  };
}

interface StagedRow {
  rowNumber: number;
  raw: Record<string, string>;
  status: 'ready' | 'warning' | 'error' | 'duplicate';
  messages: string[];
}

export default function ResourceImportPage() {
  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);
  const [kind, setKind] = React.useState<ResourceKind>('faculty');
  const [mode, setMode] = React.useState<ImportMode>('add_new_only');
  const [fileName, setFileName] = React.useState('faculty_autumn2026.csv');
  const [csvText, setCsvText] = React.useState(
    'Faculty ID,Name,Email,Department,Designation\nF-001,Faculty Name,faculty@institution.edu,Department,Assistant Professor',
  );
  const [job, setJob] = React.useState<StagedJob | null>(null);
  const [rows, setRows] = React.useState<StagedRow[]>([]);
  const [errorReportCsv, setErrorReportCsv] = React.useState('');

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setCsvText(await file.text());
  }

  async function handleStage() {
    const res = await apiFetch<{ job: StagedJob; rows: StagedRow[] }>('/resources/import/stage', {
      method: 'POST',
      body: { kind, mode, fileName, csvText },
    });
    setJob(res.job);
    setRows(res.rows);
    setStep(2);
  }

  async function handleExecute() {
    if (!job) return;
    const res = await apiFetch<{ job: StagedJob; errorReportCsv: string }>(
      '/resources/import/execute',
      { method: 'POST', body: { importId: job._id } },
    );
    setJob(res.job);
    setErrorReportCsv(res.errorReportCsv);
    setStep(4);
  }

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="SETUP / RESOURCE LIBRARY / IMPORT"
          title={
            step === 1
              ? 'Import: upload'
              : step === 2
                ? 'Import: map columns'
                : step === 3
                  ? 'Import: preview'
                  : 'Import: summary'
          }
          description="Add or update resources from a CSV file."
        />

        <div className="flex flex-wrap gap-6 border-b border-white/10 pb-3 font-mono text-xs uppercase tracking-wider">
          {['1 · UPLOAD', '2 · MAP COLUMNS', '3 · PREVIEW', '4 · IMPORT'].map((lbl, idx) => (
            <span key={lbl} className={step === idx + 1 ? 'text-yellow-400' : 'text-zinc-500'}>
              {lbl}
            </span>
          ))}
        </div>

        {step === 1 && (
          <Card>
            <CardContent className="space-y-4 p-6">
              <div className="flex flex-wrap gap-2">
                {(['faculty', 'subject', 'room'] as ResourceKind[]).map((k) => (
                  <Button
                    key={k}
                    size="sm"
                    variant={kind === k ? 'primary' : 'secondary'}
                    onClick={() => setKind(k)}
                  >
                    {k}
                  </Button>
                ))}
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant={mode === 'add_new_only' ? 'primary' : 'secondary'}
                  onClick={() => setMode('add_new_only')}
                >
                  Add new only
                </Button>
                <Button
                  size="sm"
                  variant={mode === 'add_and_update' ? 'primary' : 'secondary'}
                  onClick={() => setMode('add_and_update')}
                >
                  Add and update existing
                </Button>
              </div>
              <input type="file" accept=".csv,text/csv" onChange={(e) => void handleFile(e)} />
              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-zinc-950 p-3 font-mono text-xs text-zinc-200"
              />
              <div className="flex justify-end">
                <Button variant="primary" onClick={() => void handleStage()}>
                  Continue
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {step === 2 && job && (
          <Card>
            <CardContent className="space-y-4 p-6">
              <p className="text-sm text-zinc-300">
                Detected {job.headers.length} columns from <span className="text-zinc-100">{fileName}</span>.
              </p>
              <div className="flex flex-wrap gap-2">
                {job.headers.map((h) => (
                  <StatusChip key={h} tone="success" label={`${h} → Mapped`} />
                ))}
              </div>
              <div className="flex justify-between">
                <Button variant="secondary" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button variant="primary" onClick={() => setStep(3)}>
                  Preview rows
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {step === 3 && job && (
          <Card>
            <CardContent className="space-y-4 p-6">
              <div className="flex flex-wrap gap-2">
                <StatusChip tone="success" label={`Ready ${job.counts.ready}`} />
                <StatusChip tone="warning" label={`Warning ${job.counts.warning}`} />
                <StatusChip tone="error" label={`Error ${job.counts.error}`} />
                <StatusChip tone="neutral" label={`Duplicate ${job.counts.duplicate}`} />
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-white/5 rounded-lg border border-white/10">
                {rows.map((r) => (
                  <div key={r.rowNumber} className="flex items-center justify-between px-4 py-2.5 text-xs">
                    <span className="text-zinc-200">
                      Row {r.rowNumber}: {JSON.stringify(r.raw)}
                    </span>
                    <StatusChip
                      tone={
                        r.status === 'ready'
                          ? 'success'
                          : r.status === 'warning'
                            ? 'warning'
                            : r.status === 'error'
                              ? 'error'
                              : 'neutral'
                      }
                      label={r.status}
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-between">
                <Button variant="secondary" onClick={() => setStep(2)}>
                  Back
                </Button>
                <Button variant="primary" onClick={() => void handleExecute()}>
                  Import valid rows
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {step === 4 && job && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-4">
              <Card>
                <CardContent className="p-4">
                  <p className="mono-label">IMPORTED</p>
                  <p className="mt-1 text-2xl font-semibold text-zinc-100">{job.counts.imported}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="mono-label">UPDATED EXISTING</p>
                  <p className="mt-1 text-2xl font-semibold text-zinc-100">{job.counts.updated}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="mono-label">SKIPPED</p>
                  <p className="mt-1 text-2xl font-semibold text-amber-400">{job.counts.skipped}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="mono-label">FAILED</p>
                  <p className="mt-1 text-2xl font-semibold text-red-400">{job.counts.failed}</p>
                </CardContent>
              </Card>
            </div>
            <div className="flex justify-between">
              {errorReportCsv ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    const blob = new Blob([errorReportCsv], { type: 'text/csv' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'import-report.csv';
                    a.click();
                  }}
                >
                  Download report
                </Button>
              ) : (
                <div />
              )}
              <Link href="/resources">
                <Button variant="primary">Done</Button>
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
