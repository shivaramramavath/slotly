'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import type { BlueprintDocumentState } from '@slotly/ops';
import { evaluateBlueprint, type ValidationSnapshot } from '@slotly/validation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { FormField, inputClassName } from '@/components/ui/form-field';
import { StatusChip } from '@/components/ui/status-chip';
import { TopNav } from '@/components/ui/top-nav';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';

interface AutoProposal {
  subjectId: string;
  subjectName: string;
  facultyId: string | null;
  facultyName: string | null;
  reason: string;
  status: 'proposed' | 'required';
}

export default function GuidedBlueprintPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { pushToast } = useToast();

  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);
  const [resourceTab, setResourceTab] = React.useState<'faculty' | 'rooms'>('faculty');
  const [project, setProject] = React.useState<{
    _id: string;
    name: string;
    status: string;
    blueprintId: string;
  } | null>(null);
  const [snapshot, setSnapshot] = React.useState<ValidationSnapshot | null>(null);
  const [defaultsUpdated, setDefaultsUpdated] = React.useState(false);
  const [bpState, setBpState] = React.useState<BlueprintDocumentState | null>(null);
  const [rev, setRev] = React.useState(0);

  // Modals
  const [proposals, setProposals] = React.useState<AutoProposal[] | null>(null);
  const [tplOpen, setTplOpen] = React.useState(false);
  const [tplName, setTplName] = React.useState('');

  React.useEffect(() => {
    apiFetch<{
      project: { _id: string; name: string; status: string; blueprintId: string };
      snapshot: { resources: ValidationSnapshot };
      defaultsUpdated: boolean;
    }>(`/projects/${params.id}`)
      .then((res) => {
        setProject(res.project);
        setSnapshot(res.snapshot.resources);
        setDefaultsUpdated(res.defaultsUpdated);
        return apiFetch<{ rev: number; state: BlueprintDocumentState }>(
          `/blueprints/${res.project.blueprintId}`,
        );
      })
      .then((bp) => {
        setRev(bp.rev);
        setBpState(bp.state);
      })
      .catch(() => undefined);
  }, [params.id]);

  async function sendOp(op: Record<string, unknown>) {
    if (!project) return;
    const opWithMeta = {
      ...op,
      opId: `op_${crypto.randomUUID()}`,
      schemaVersion: 1,
    };
    const res = await apiFetch<{ rev: number; state: BlueprintDocumentState }>(
      `/blueprints/${project.blueprintId}/ops`,
      {
        method: 'POST',
        body: { baseRev: rev, ops: [opWithMeta] },
      },
    );
    setRev(res.rev);
    setBpState(res.state);
  }

  async function handleUndo() {
    if (!project) return;
    const res = await apiFetch<{ rev: number; state: BlueprintDocumentState }>(
      `/blueprints/${project.blueprintId}/undo`,
      { method: 'POST' },
    );
    setRev(res.rev);
    setBpState(res.state);
  }

  async function handleRedo() {
    if (!project) return;
    const res = await apiFetch<{ rev: number; state: BlueprintDocumentState }>(
      `/blueprints/${project.blueprintId}/redo`,
      { method: 'POST' },
    );
    setRev(res.rev);
    setBpState(res.state);
  }

  async function handleAutoAssign() {
    if (!project) return;
    const res = await apiFetch<{ proposals: AutoProposal[] }>(
      `/blueprints/${project.blueprintId}/auto-assign`,
      { method: 'POST' },
    );
    setProposals(res.proposals);
  }

  async function applyProposals() {
    if (!project || !proposals) return;
    const ops = proposals
      .filter((p) => p.status === 'proposed' && p.facultyId)
      .map((p) => ({
        opId: `auto_${p.subjectId}_${Date.now()}`,
        schemaVersion: 1,
        type: 'assignFaculty',
        subjectId: p.subjectId,
        facultyId: p.facultyId,
        source: 'auto',
      }));
    if (ops.length > 0) {
      const res = await apiFetch<{ rev: number; state: BlueprintDocumentState }>(
        `/blueprints/${project.blueprintId}/ops`,
        { method: 'POST', body: { baseRev: rev, ops } },
      );
      setRev(res.rev);
      setBpState(res.state);
    }
    setProposals(null);
    pushToast(`Applied ${ops.length} assignment(s)`, 'success');
  }

  async function handleValidateAndContinue() {
    if (!project) return;
    await apiFetch(`/blueprints/${project.blueprintId}/validate`, { method: 'POST' });
    router.push(`/projects/${project._id}/validate`);
  }

  async function handleSaveTemplate() {
    if (!project || !tplName.trim()) return;
    await apiFetch('/templates', {
      method: 'POST',
      body: { projectId: project._id, name: tplName.trim(), visibility: 'private' },
    });
    setTplOpen(false);
    pushToast('Saved as template', 'success');
  }

  if (!project || !bpState || !snapshot) {
    return (
      <div className="min-h-screen">
        <TopNav role="DESIGNER" />
        <main className="mx-auto max-w-6xl px-4 py-8 text-sm text-zinc-400">
          Loading blueprint...
        </main>
      </div>
    );
  }

  const report = evaluateBlueprint(snapshot, bpState);

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className="mono-label">TIMETABLES / {project.name.toUpperCase()} / BLUEPRINT</p>
            <h1 className="mt-1 text-2xl font-semibold text-zinc-100">
              {step === 1
                ? 'Academic setup'
                : step === 2
                  ? 'Subjects & curriculum'
                  : step === 3
                    ? 'Resources'
                    : 'Review & finish'}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip tone="info" label={`rev ${rev}`} />
            <div className="inline-flex rounded-lg border border-white/15 p-0.5 text-xs">
              <span className="rounded-md bg-white/10 px-2.5 py-1 text-zinc-100">Guided</span>
              <Link
                href={`/projects/${project._id}/canvas`}
                className="px-2.5 py-1 text-zinc-400 hover:text-zinc-100"
              >
                Canvas
              </Link>
            </div>
            <Button size="sm" variant="secondary" onClick={() => void handleUndo()}>
              Undo
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void handleRedo()}>
              Redo
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setTplOpen(true)}>
              Save as template
            </Button>
          </div>
        </div>

        {defaultsUpdated ? (
          <Card className="border-blue-500/30">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <div className="flex items-center gap-2">
                <StatusChip tone="info" label="UPDATED" />
                <span className="text-zinc-300">
                  Institution defaults changed after this project snapshot was created.
                </span>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  void apiFetch(`/projects/${project._id}/snapshot-update`, { method: 'POST' }).then(
                    () => {
                      setDefaultsUpdated(false);
                      pushToast('Project snapshot updated', 'success');
                    },
                  )
                }
              >
                Apply new snapshot
              </Button>
            </CardContent>
          </Card>
        ) : null}

        <div className="flex flex-wrap gap-6 border-b border-white/10 pb-3 font-mono text-xs uppercase tracking-wider">
          {[
            '1 · ACADEMIC SETUP',
            '2 · SUBJECTS & CURRICULUM',
            '3 · RESOURCES',
            '4 · REVIEW & FINISH',
          ].map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep((idx + 1) as 1 | 2 | 3 | 4)}
              className={step === idx + 1 ? 'text-yellow-400' : 'text-zinc-500 hover:text-zinc-300'}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {step === 1 && (
              <>
                <Card>
                  <CardHeader>
                    <span className="mono-label">ACADEMIC PERIOD</span>
                  </CardHeader>
                  <CardContent className="grid gap-3 p-5 text-sm sm:grid-cols-2">
                    <div>
                      <span className="text-zinc-400">Academic year: </span>
                      <span className="text-zinc-100">{bpState.scope.academicYear}</span>
                    </div>
                    <div>
                      <span className="text-zinc-400">Academic term: </span>
                      <span className="text-zinc-100">{bpState.scope.term}</span>
                    </div>
                    <div>
                      <span className="text-zinc-400">Year of study: </span>
                      <span className="text-zinc-100">{bpState.scope.yearOfStudy}</span>
                    </div>
                    <div>
                      <span className="text-zinc-400">Semester: </span>
                      <span className="text-zinc-100">{bpState.scope.semester}</span>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <span className="mono-label">STUDENT STRENGTH</span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          void sendOp({
                            type: 'addSection',
                            sectionId: `sec_${Date.now()}`,
                            name: `Section ${bpState.sections.length + 1}`,
                            strength: 60,
                          })
                        }
                      >
                        Add section
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="divide-y divide-white/5 p-0">
                    {bpState.sections.map((sec) => (
                      <div
                        key={sec.sectionId}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"
                      >
                        <span className="font-medium text-zinc-100">{sec.name}</span>
                        <div className="flex items-center gap-3">
                          <input
                            type="number"
                            min={1}
                            value={sec.strength}
                            onChange={(e) =>
                              void sendOp({
                                type: 'setStrength',
                                sectionId: sec.sectionId,
                                strength: Number(e.target.value || 1),
                              })
                            }
                            className="w-20 rounded border border-white/15 bg-zinc-950 px-2 py-1 text-right font-mono text-xs text-zinc-100"
                          />
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void sendOp({ type: 'removeSection', sectionId: sec.sectionId })
                            }
                          >
                            Remove
                          </Button>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
                <div className="flex justify-end">
                  <Button variant="primary" onClick={() => setStep(2)}>
                    Continue to Subjects & curriculum
                  </Button>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <Card>
                  <CardHeader>
                    <span className="mono-label">CURRICULUM SUBJECTS (FROM LIBRARY ONLY)</span>
                  </CardHeader>
                  <CardContent className="space-y-4 p-5">
                    <div className="flex flex-wrap gap-2">
                      {snapshot.subjects
                        .filter((s) => !bpState.subjects.some((b) => b.subjectId === s.id))
                        .map((s) => (
                          <Button
                            key={s.id}
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              void sendOp({
                                type: 'addSubject',
                                subjectId: s.id,
                                code: s.code,
                                name: s.name,
                                periodsPerWeek: 4,
                                consecutivePeriods: 1,
                                requiredRoomType: s.requiredRoomType,
                                requiredEquipment: s.requiredEquipment,
                                isRequired: true,
                              })
                            }
                          >
                            + {s.name} ({s.code})
                          </Button>
                        ))}
                    </div>

                    <div className="divide-y divide-white/5 rounded-lg border border-white/10">
                      {bpState.subjects.map((sub) => (
                        <div
                          key={sub.subjectId}
                          className="flex items-center justify-between px-4 py-3 text-sm"
                        >
                          <div>
                            <div className="font-medium text-zinc-100">{sub.name}</div>
                            <div className="font-mono text-xs text-zinc-400">
                              {sub.code} · {sub.periodsPerWeek} periods/wk
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void sendOp({ type: 'removeSubject', subjectId: sub.subjectId })
                            }
                          >
                            Remove
                          </Button>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
                <div className="flex justify-between">
                  <Button variant="secondary" onClick={() => setStep(1)}>
                    Back
                  </Button>
                  <Button variant="primary" onClick={() => setStep(3)}>
                    Continue to Resources
                  </Button>
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <div className="flex items-center justify-between">
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant={resourceTab === 'faculty' ? 'primary' : 'secondary'}
                      onClick={() => setResourceTab('faculty')}
                    >
                      Faculty
                    </Button>
                    <Button
                      size="sm"
                      variant={resourceTab === 'rooms' ? 'primary' : 'secondary'}
                      onClick={() => setResourceTab('rooms')}
                    >
                      Rooms & Labs
                    </Button>
                  </div>
                  <Button size="sm" variant="primary" onClick={() => void handleAutoAssign()}>
                    Automatic
                  </Button>
                </div>

                {resourceTab === 'faculty' ? (
                  <Card>
                    <CardContent className="divide-y divide-white/5 p-0">
                      {bpState.subjects.map((sub) => {
                        const eligible = snapshot.faculty.filter((f) =>
                          f.qualifiedSubjectIds.includes(sub.subjectId),
                        );
                        return (
                          <div
                            key={sub.subjectId}
                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"
                          >
                            <div>
                              <div className="font-medium text-zinc-100">{sub.name}</div>
                              <div className="text-xs text-zinc-400">
                                {sub.periodsPerWeek} periods/wk
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <select
                                value={sub.assignedFacultyId ?? ''}
                                onChange={(e) =>
                                  void sendOp({
                                    type: 'assignFaculty',
                                    subjectId: sub.subjectId,
                                    facultyId: e.target.value || null,
                                    source: 'manual',
                                  })
                                }
                                className="rounded border border-white/15 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                              >
                                <option value="">Unassigned</option>
                                {eligible.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.name} (max {f.maxPeriods})
                                  </option>
                                ))}
                              </select>
                              <StatusChip
                                tone={sub.assignedFacultyId ? 'success' : 'error'}
                                label={
                                  sub.assignedFacultyId
                                    ? sub.facultyAssignSource === 'auto'
                                      ? 'Auto-assigned'
                                      : 'Assigned'
                                    : 'Required'
                                }
                              />
                            </div>
                          </div>
                        );
                      })}
                    </CardContent>
                  </Card>
                ) : (
                  <Card>
                    <CardContent className="divide-y divide-white/5 p-0">
                      {bpState.subjects.map((sub) => (
                        <div
                          key={sub.subjectId}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"
                        >
                          <div>
                            <div className="font-medium text-zinc-100">{sub.name}</div>
                            <div className="text-xs text-zinc-400">
                              Requires {sub.requiredRoomType}
                            </div>
                          </div>
                          <select
                            value={sub.assignedRoomId ?? ''}
                            onChange={(e) =>
                              void sendOp({
                                type: 'assignRoom',
                                subjectId: sub.subjectId,
                                roomId: e.target.value || null,
                                source: 'manual',
                              })
                            }
                            className="rounded border border-white/15 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                          >
                            <option value="">Any compatible room</option>
                            {snapshot.rooms
                              .filter((r) => r.type !== 'faculty_room')
                              .map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.name} (cap {r.capacity})
                                </option>
                              ))}
                          </select>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                <div className="flex justify-between">
                  <Button variant="secondary" onClick={() => setStep(2)}>
                    Back
                  </Button>
                  <Button variant="primary" onClick={() => setStep(4)}>
                    Continue to Review & finish
                  </Button>
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <Card>
                  <CardHeader>
                    <span className="mono-label">BLUEPRINT CHECKLIST</span>
                  </CardHeader>
                  <CardContent className="space-y-3 p-5">
                    {report.issues.length === 0 ? (
                      <p className="text-sm text-emerald-300">
                        All required Blueprint checks pass! Ready to validate.
                      </p>
                    ) : (
                      report.issues.map((issue, idx) => (
                        <div
                          key={`${issue.ruleId}_${idx}`}
                          className="flex items-center justify-between gap-3 rounded-lg border border-white/10 px-4 py-3 text-sm"
                        >
                          <div>
                            <span className="text-zinc-100">{issue.message}</span>
                            <div className="mono-label mt-0.5">{issue.group}</div>
                          </div>
                          <StatusChip
                            tone={
                              issue.severity === 'error'
                                ? 'error'
                                : issue.severity === 'warning'
                                  ? 'warning'
                                  : 'info'
                            }
                            label={issue.severity === 'error' ? 'Blocking' : issue.severity}
                          />
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <div className="flex justify-between">
                  <Button variant="secondary" onClick={() => setStep(3)}>
                    Back
                  </Button>
                  <Button variant="primary" onClick={() => void handleValidateAndContinue()}>
                    Validate Blueprint
                  </Button>
                </div>
              </>
            )}
          </div>

          <aside className="space-y-4">
            <Card>
              <CardContent className="space-y-3 p-5">
                <p className="mono-label">BLUEPRINT READINESS</p>
                <div className="text-3xl font-semibold text-zinc-100">
                  {report.readinessPercent}%
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="text-red-400">{report.blockingCount} blocking</span>
                  <span className="text-amber-400">{report.warningCount} warnings</span>
                  <span className="text-blue-400">{report.optionalCount} optional</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-2 p-5">
                <div className="flex items-center justify-between">
                  <span className="mono-label">ADVANCED SETTINGS</span>
                  <Link
                    href={`/projects/${project._id}/advanced`}
                    className="text-xs text-yellow-400 hover:underline"
                  >
                    Open →
                  </Link>
                </div>
                <p className="text-xs text-zinc-400">
                  Default settings work for most timetables. Open Advanced Settings only when you
                  need additional control.
                </p>
              </CardContent>
            </Card>
          </aside>
        </div>
      </main>

      {proposals ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <Card className="w-full max-w-lg">
            <CardHeader>
              <span className="mono-label">AUTOMATIC ASSIGNMENT PROPOSALS</span>
            </CardHeader>
            <CardContent className="space-y-3 p-5 text-sm">
              {proposals.map((p) => (
                <div key={p.subjectId} className="rounded-lg border border-white/10 p-3">
                  <div className="flex justify-between font-medium text-zinc-100">
                    <span>
                      {p.subjectName} → {p.facultyName ?? 'No eligible faculty'}
                    </span>
                    <StatusChip
                      tone={p.status === 'proposed' ? 'success' : 'error'}
                      label={p.status}
                    />
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">{p.reason}</p>
                </div>
              ))}
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => setProposals(null)}>
                  Cancel
                </Button>
                <Button variant="primary" onClick={() => void applyProposals()}>
                  Apply {proposals.filter((p) => p.status === 'proposed').length} assignments
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tplOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <Card className="w-full max-w-md">
            <CardContent className="space-y-4 p-6">
              <h2 className="text-lg font-semibold text-zinc-100">Save as template</h2>
              <FormField id="tpl-name" label="TEMPLATE NAME">
                <input
                  id="tpl-name"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="e.g. Standard semester template"
                  className={inputClassName}
                />
              </FormField>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setTplOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" onClick={() => void handleSaveTemplate()}>
                  Save template
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
