'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type {
  ConstraintLimit,
  HardRuleConfig,
  SoftPreferenceConfig,
  SoftPriority,
} from '@slotly/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { WorkflowBar } from '@/components/ui/workflow-bar';
import { apiFetch } from '@/shared/api/api-client';

interface ConstraintSetDto {
  _id: string;
  projectId: string;
  version: number;
  versionLabel: string;
  hardRules: HardRuleConfig[];
  softPreferences: SoftPreferenceConfig[];
  limits: ConstraintLimit[];
}

export default function ProjectConstraintsPage() {
  const params = useParams<{ id: string }>();
  const [projectName, setProjectName] = React.useState('Project');
  const [data, setData] = React.useState<ConstraintSetDto | null>(null);
  const [hardRules, setHardRules] = React.useState<HardRuleConfig[]>([]);
  const [softPrefs, setSoftPrefs] = React.useState<SoftPreferenceConfig[]>([]);
  const [limits, setLimits] = React.useState<ConstraintLimit[]>([]);
  const [limitError, setLimitError] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [resetOpen, setResetOpen] = React.useState(false);
  const [resetOverrides, setResetOverrides] = React.useState<
    Array<{ key: string; label: string; from: string; to: string }>
  >([]);

  const load = React.useCallback(async () => {
    const [projRes, cset] = await Promise.all([
      apiFetch<{ project: { name: string } }>(`/projects/${params.id}`),
      apiFetch<ConstraintSetDto>(`/projects/${params.id}/constraints`),
    ]);
    setProjectName(projRes.project.name);
    setData(cset);
    setHardRules(cset.hardRules);
    setSoftPrefs(cset.softPreferences);
    setLimits(cset.limits);
    setLimitError({});
  }, [params.id]);

  React.useEffect(() => {
    void load().catch(() => undefined);
  }, [load]);

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    setLimitError({});
    try {
      const updated = await apiFetch<ConstraintSetDto>(`/projects/${params.id}/constraints`, {
        method: 'PUT',
        body: JSON.stringify({
          hardRules: hardRules.map((h) => ({ id: h.id, enabled: h.enabled })),
          softPreferences: softPrefs.map((s) => ({
            id: s.id,
            enabled: s.enabled,
            priority: s.enabled ? s.priority ?? 'Medium' : null,
          })),
          limits: limits.map((l) => ({ key: l.key, current: l.current })),
        }),
      });
      setData(updated);
      setHardRules(updated.hardRules);
      setSoftPrefs(updated.softPreferences);
      setLimits(updated.limits);
      setNotice(`Saved ${updated.versionLabel.toUpperCase()}. Earlier validation marked stale.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save constraints';
      const overLim = limits.find(
        (l) => l.institutionMax !== null && l.current !== null && l.current > l.institutionMax,
      );
      if (overLim) {
        setLimitError({ [overLim.key]: msg });
      } else {
        setNotice(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  const openReset = async () => {
    const res = await apiFetch<{
      overrides: Array<{ key: string; label: string; from: string; to: string }>;
    }>(`/projects/${params.id}/constraints/reset-preview`);
    setResetOverrides(res.overrides);
    setResetOpen(true);
  };

  const confirmReset = async () => {
    const updated = await apiFetch<ConstraintSetDto>(`/projects/${params.id}/constraints/reset`, {
      method: 'POST',
    });
    setData(updated);
    setHardRules(updated.hardRules);
    setSoftPrefs(updated.softPreferences);
    setLimits(updated.limits);
    setLimitError({});
    setResetOpen(false);
    setNotice(`Reset to institution defaults (${updated.versionLabel.toUpperCase()}).`);
  };

  const stepLimit = (lim: ConstraintLimit, delta: number) => {
    if (lim.type === 'REQUIRED' || lim.type === 'OPTIONAL') return;
    const nextVal = Math.max(1, (lim.current ?? 0) + delta);
    setLimits((prev) =>
      prev.map((item) =>
        item.key === lim.key
          ? {
              ...item,
              current: nextVal,
              source: nextVal === item.institutionDefault ? 'INHERITED' : 'OVERRIDDEN',
            }
          : item,
      ),
    );
    if (lim.institutionMax !== null && nextVal > lim.institutionMax) {
      setLimitError((prev) => ({
        ...prev,
        [lim.key]: `Not allowed. A project cannot go above the institution rule of ${lim.institutionMax}.`,
      }));
    } else {
      setLimitError((prev) => {
        const copy = { ...prev };
        delete copy[lim.key];
        return copy;
      });
    }
  };

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow={`TIMETABLES / ${projectName.toUpperCase()}`}
          title="Constraints"
          description="What the timetable must follow, and what it should aim for."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip tone="info">Project · In Progress</StatusChip>
              <StatusChip tone="neutral">
                CONSTRAINT SET {(data?.versionLabel ?? 'c1').toUpperCase()}
              </StatusChip>
              <Link href={`/projects/${params.id}/validate`}>
                <Button variant="secondary">Cancel</Button>
              </Link>
              <Button variant="secondary" onClick={() => void openReset()}>
                Reset to Defaults
              </Button>
              <Button variant="primary" onClick={() => void handleSave()} disabled={saving}>
                {saving ? 'Saving...' : 'Save Constraints'}
              </Button>
            </div>
          }
        />

        <WorkflowBar currentStage="Blueprint" />

        {notice ? (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-200">
            {notice}
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <Card>
              <CardHeader
                title="Hard constraints"
                subtitle="Rules that must never be violated. A timetable that breaks one is invalid. They cannot be switched off silently."
              />
              <CardContent className="space-y-3">
                <div className="grid grid-cols-[1fr_48px_96px_88px] gap-2 border-b border-white/10 pb-2 text-[11px] uppercase tracking-wider text-zinc-400">
                  <span>Rule and why</span>
                  <span>Current</span>
                  <span>Type</span>
                  <span>Source</span>
                </div>
                {hardRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="grid grid-cols-[1fr_48px_96px_88px] items-center gap-2 border-b border-white/5 py-2 text-sm last:border-none"
                  >
                    <div>
                      <p className="text-zinc-100">{rule.title}</p>
                      {rule.description ? (
                        <p className="text-xs text-zinc-400">{rule.description}</p>
                      ) : null}
                    </div>
                    <div>
                      {rule.type === 'CONFIGURABLE' ? (
                        <button
                          type="button"
                          onClick={() =>
                            setHardRules((prev) =>
                              prev.map((r) =>
                                r.id === rule.id
                                  ? {
                                      ...r,
                                      enabled: !r.enabled,
                                      source: !r.enabled ? 'INHERITED' : 'OVERRIDDEN',
                                    }
                                  : r,
                              ),
                            )
                          }
                          className="rounded border border-white/15 px-2 py-0.5 text-xs text-zinc-200 hover:bg-white/10"
                        >
                          {rule.enabled ? 'On' : 'Off'}
                        </button>
                      ) : (
                        <span className="text-xs text-zinc-300">On</span>
                      )}
                    </div>
                    <div>
                      <StatusChip tone={rule.type === 'CONFIGURABLE' ? 'info' : 'neutral'}>
                        {rule.type}
                      </StatusChip>
                    </div>
                    <div>
                      <StatusChip tone={rule.source === 'OVERRIDDEN' ? 'info' : 'neutral'}>
                        {rule.source}
                      </StatusChip>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader
                title="Soft preferences"
                subtitle="Goals that improve quality. Switch one off and it has no priority. Slotly may leave one unmet."
              />
              <CardContent className="space-y-3">
                <div className="grid grid-cols-[1fr_52px_160px_88px] gap-2 border-b border-white/10 pb-2 text-[11px] uppercase tracking-wider text-zinc-400">
                  <span>Preference</span>
                  <span>Use</span>
                  <span>Priority</span>
                  <span>Source</span>
                </div>
                {softPrefs.map((pref) => (
                  <div
                    key={pref.id}
                    className="grid grid-cols-[1fr_52px_160px_88px] items-center gap-2 border-b border-white/5 py-2 text-sm last:border-none"
                  >
                    <span className={pref.enabled ? 'text-zinc-100' : 'text-zinc-500'}>
                      {pref.title}
                    </span>
                    <button
                      type="button"
                      aria-label={`Toggle ${pref.title}`}
                      onClick={() =>
                        setSoftPrefs((prev) =>
                          prev.map((p) =>
                            p.id === pref.id
                              ? {
                                  ...p,
                                  enabled: !p.enabled,
                                  priority: !p.enabled ? p.priority ?? 'Medium' : null,
                                }
                              : p,
                          ),
                        )
                      }
                      className={`h-5 w-9 rounded-full transition ${
                        pref.enabled ? 'bg-zinc-200' : 'bg-zinc-800'
                      }`}
                    >
                      <span
                        className={`block h-4 w-4 rounded-full bg-zinc-950 transition ${
                          pref.enabled ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                    <div className="flex gap-2 text-xs">
                      {!pref.enabled ? (
                        <span className="text-zinc-500">—</span>
                      ) : (
                        (['High', 'Medium', 'Low'] as SoftPriority[]).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() =>
                              setSoftPrefs((prev) =>
                                prev.map((p) => (p.id === pref.id ? { ...p, priority: lvl } : p)),
                              )
                            }
                            className={`rounded px-1.5 py-0.5 ${
                              pref.priority === lvl
                                ? 'bg-white/15 font-medium text-white'
                                : 'text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {lvl}
                          </button>
                        ))
                      )}
                    </div>
                    <StatusChip tone="neutral">{pref.source}</StatusChip>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader title="Limits" />
              <CardContent className="space-y-5">
                {(['SECTION', 'FACULTY', 'LABORATORY'] as const).map((grp) => (
                  <div key={grp} className="space-y-2">
                    <p className="mono-label text-zinc-500">{grp}</p>
                    {limits
                      .filter((l) => l.group === grp)
                      .map((lim) => (
                        <div key={lim.key} className="border-b border-white/5 pb-3 last:border-none">
                          <div className="grid grid-cols-[1fr_92px_96px_88px] items-center gap-2 text-sm">
                            <div>
                              <p className="text-zinc-100">{lim.label}</p>
                              <p className="text-xs text-zinc-400">{lim.description}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              {lim.current === null ? (
                                <span className="text-xs text-zinc-500">Not set</span>
                              ) : (
                                <div className="flex items-center gap-2 rounded border border-white/10 px-2 py-1 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => stepLimit(lim, -1)}
                                    disabled={lim.type === 'REQUIRED'}
                                    className="text-zinc-400 hover:text-white disabled:opacity-40"
                                  >
                                    −
                                  </button>
                                  <span className="w-4 text-center text-zinc-100">{lim.current}</span>
                                  <button
                                    type="button"
                                    onClick={() => stepLimit(lim, 1)}
                                    disabled={lim.type === 'REQUIRED'}
                                    className="text-zinc-400 hover:text-white disabled:opacity-40"
                                  >
                                    +
                                  </button>
                                </div>
                              )}
                            </div>
                            <StatusChip tone={lim.type === 'CONFIGURABLE' ? 'info' : 'neutral'}>
                              {lim.type}
                            </StatusChip>
                            <StatusChip tone={lim.source === 'OVERRIDDEN' ? 'info' : 'neutral'}>
                              {lim.source}
                            </StatusChip>
                          </div>
                          {limitError[lim.key] ? (
                            <p className="mt-1.5 text-xs text-red-400">● {limitError[lim.key]}</p>
                          ) : null}
                        </div>
                      ))}
                  </div>
                ))}
                <p className="text-xs text-zinc-500">
                  A project can tighten a limit but never break a mandatory institution rule. Changes
                  here never change your institution defaults.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader
                title="Room types and fixed rooms"
                subtitle="Every room assignment respects availability, capacity, equipment and room restrictions."
              />
              <CardContent className="space-y-3 text-sm">
                <div className="grid grid-cols-[150px_1fr] gap-2">
                  <span className="font-medium text-zinc-200">Fixed classroom</span>
                  <span className="text-zinc-400">
                    A section&apos;s regular classroom. Kept for its regular teaching sessions,
                    never forced on every subject.
                  </span>
                </div>
                <div className="grid grid-cols-[150px_1fr] gap-2">
                  <span className="font-medium text-zinc-200">General-purpose room</span>
                  <span className="text-zinc-400">
                    Any compatible class can use it when it is free and big enough.
                  </span>
                </div>
                <div className="grid grid-cols-[150px_1fr] gap-2">
                  <span className="font-medium text-zinc-200">Specialist room</span>
                  <span className="text-zinc-400">
                    For subjects that need it, such as a seminar hall or studio. Chosen by the
                    subject&apos;s needs.
                  </span>
                </div>
                <div className="grid grid-cols-[150px_1fr] gap-2">
                  <span className="font-medium text-zinc-200">Laboratory</span>
                  <span className="text-zinc-400">
                    Lab sessions only, in a compatible lab with the right equipment and consecutive
                    periods.
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {resetOpen ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <Card className="w-full max-w-md border-white/15 bg-zinc-950">
              <CardHeader
                title="Reset to institution defaults?"
                subtitle={`This project has ${resetOverrides.length} override${resetOverrides.length === 1 ? '' : 's'}.`}
              />
              <CardContent className="space-y-4 text-sm">
                {resetOverrides.length === 0 ? (
                  <p className="text-zinc-400">No overrides are currently active.</p>
                ) : (
                  <div className="space-y-2 border-y border-white/10 py-3">
                    {resetOverrides.map((ov) => (
                      <div key={ov.key} className="flex items-center justify-between text-xs">
                        <span className="text-zinc-200">{ov.label}</span>
                        <span className="font-mono text-zinc-300">
                          {ov.from} → {ov.to}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-xs text-zinc-400">
                  The override is removed from this project. Your institution defaults are not
                  changed. Validation will need to run again.
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setResetOpen(false)}>
                    Cancel
                  </Button>
                  <Button variant="primary" onClick={() => void confirmReset()}>
                    Reset to Defaults
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}
      </main>
    </div>
  );
}
