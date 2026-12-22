'use client';

import * as React from 'react';
import Link from 'next/link';
import type { BlueprintDocumentState, BlueprintOp } from '@slotly/ops';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Sliders,
  Sparkles,
  Trash2,
  Wand2,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Combobox, type ComboboxOption } from '@/shared/ui/combobox';
import { routes } from '@/config/routes';
import type { AiProposalState } from '@/stores/blueprint-store';
import type { ResourceRowDto } from '@/features/resources/api/resources.api';
import type { CanvasGraphNode } from '../api/canvas.api';
import { formatRoomType } from '../model/drop-rules';

export type InspectorTab = 'General' | 'Resources' | 'Constraints' | 'Checks' | 'AI';

type EnqueueOpFn = (op: Omit<BlueprintOp, 'opId' | 'schemaVersion' | 'actorId'>) => void;

export function RightInspector({
  projectId,
  collapsed,
  activeTab,
  selectedNode,
  state,
  issueCount,
  proposal,
  aiAvailable,
  aiInput,
  aiBusy,
  aiError,
  facultyList,
  subjectList,
  roomList,
  autoAssignBusy,
  onToggleCollapse,
  onSelectTab,
  onEnqueueOp,
  onAutoAssign,
  onAiInputChange,
  onAiPrompt,
  onAiAccept,
  onAiReject,
}: {
  projectId: string;
  collapsed: boolean;
  activeTab: InspectorTab;
  selectedNode: CanvasGraphNode | null;
  state: BlueprintDocumentState;
  issueCount: number;
  proposal: AiProposalState | null;
  aiAvailable: boolean;
  aiInput: string;
  aiBusy: boolean;
  aiError: string | null;
  facultyList: ResourceRowDto[];
  subjectList: ResourceRowDto[];
  roomList: ResourceRowDto[];
  autoAssignBusy: boolean;
  onToggleCollapse: () => void;
  onSelectTab: (tab: InspectorTab) => void;
  onEnqueueOp: EnqueueOpFn;
  onAutoAssign: () => void;
  onAiInputChange: (v: string) => void;
  onAiPrompt: () => void;
  onAiAccept: () => void;
  onAiReject: () => void;
}) {
  const [subjectToAdd, setSubjectToAdd] = React.useState('');
  const [labelDraft, setLabelDraft] = React.useState('');
  const [strengthDraft, setStrengthDraft] = React.useState(60);

  const selectedSection = React.useMemo(
    () =>
      selectedNode?.level === 'section'
        ? state.sections.find((s) => s.sectionId === selectedNode.id) ?? null
        : null,
    [selectedNode, state.sections],
  );

  React.useEffect(() => {
    setLabelDraft(selectedNode?.label ?? '');
    setStrengthDraft(selectedSection?.strength ?? selectedNode?.strength ?? 60);
  }, [selectedNode, selectedSection]);

  const teachableRooms = React.useMemo(
    () => roomList.filter((r) => r.type !== 'faculty_room' && !r.archivedAt),
    [roomList],
  );

  const addedSubjectIds = React.useMemo(
    () => new Set(state.subjects.map((s) => s.subjectId)),
    [state.subjects],
  );

  const availableSubjectsToAdd = React.useMemo(
    () => subjectList.filter((s) => !s.archivedAt && !addedSubjectIds.has(s._id)),
    [subjectList, addedSubjectIds],
  );

  const tabs: Array<{ id: InspectorTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'General', label: 'General', icon: <Wrench className="h-4 w-4" /> },
    { id: 'Resources', label: 'Resources', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'Constraints', label: 'Constraints', icon: <Sliders className="h-4 w-4" /> },
    { id: 'Checks', label: 'Checks', icon: <AlertTriangle className="h-4 w-4" />, badge: issueCount },
    { id: 'AI', label: 'Slotly AI', icon: <Sparkles className="h-4 w-4 text-yellow-400" /> },
  ];

  if (collapsed) {
    return (
      <aside
        aria-label="Collapsed inspector rail"
        className="flex w-12 shrink-0 flex-col items-center gap-2 border-l border-white/10 bg-[#0b0b0e] py-3"
      >
        <button
          type="button"
          title="Expand inspector"
          onClick={onToggleCollapse}
          className="rounded p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="h-px w-6 bg-white/10" />
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            title={t.label}
            onClick={() => {
              onSelectTab(t.id);
              onToggleCollapse();
            }}
            className="relative rounded p-2 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            {t.icon}
            {t.badge ? (
              <span className="absolute -right-0.5 -top-0.5 rounded-full bg-amber-500 px-1 font-mono text-[9px] font-bold text-black">
                {t.badge}
              </span>
            ) : null}
          </button>
        ))}
      </aside>
    );
  }

  return (
    <aside
      aria-label="Node inspector"
      className="flex w-96 shrink-0 flex-col border-l border-white/10 bg-[#0b0b0e]"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="mono-label text-[10px] text-zinc-400">
            {selectedNode ? selectedNode.level.toUpperCase() : 'INSPECTOR'}
          </p>
          <p className="truncate text-xs font-semibold text-zinc-100">
            {selectedNode ? selectedNode.label : 'Select a node'}
          </p>
        </div>
        <button
          type="button"
          title="Collapse inspector"
          onClick={onToggleCollapse}
          className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="flex border-b border-white/10 px-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onSelectTab(t.id)}
            className={`relative px-2.5 py-2 text-[11px] font-medium transition ${
              activeTab === t.id
                ? 'border-b-2 border-white/70 text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {t.id === 'AI' ? 'AI' : t.label}
            {t.badge ? (
              <span className="ml-1 rounded bg-amber-500/20 px-1 font-mono text-[9px] text-amber-300">
                {t.badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
        {activeTab === 'General' && (
          <div className="space-y-3 text-zinc-300">
            {selectedNode && selectedNode.id !== 'inst' ? (
              <div className="space-y-1.5">
                <label htmlFor="node-name-input" className="mono-label block text-[10px] text-zinc-400">
                  NODE NAME
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="node-name-input"
                    value={labelDraft}
                    onChange={(e) => setLabelDraft(e.target.value)}
                    className="h-8 flex-1 rounded-lg border border-white/15 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!labelDraft.trim() || labelDraft === selectedNode.label}
                    onClick={() => {
                      if (selectedSection) {
                        onEnqueueOp({
                          type: 'renameSection',
                          sectionId: selectedSection.sectionId,
                          name: labelDraft.trim(),
                        } as never);
                      } else {
                        onEnqueueOp({
                          type: 'renameHierarchyNode',
                          nodeId: selectedNode.id,
                          label: labelDraft.trim(),
                        } as never);
                      }
                    }}
                  >
                    Save
                  </Button>
                </div>
              </div>
            ) : null}

            {selectedSection ? (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="sec-strength" className="mono-label block text-[10px] text-zinc-400">
                    STUDENT STRENGTH
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="sec-strength"
                      type="number"
                      min={1}
                      max={1000}
                      value={strengthDraft}
                      onChange={(e) => setStrengthDraft(Number(e.target.value || 1))}
                      className="h-8 w-24 rounded-lg border border-white/15 bg-zinc-950 px-2.5 font-mono text-xs text-zinc-100"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={strengthDraft === selectedSection.strength}
                      onClick={() =>
                        onEnqueueOp({
                          type: 'setStrength',
                          sectionId: selectedSection.sectionId,
                          strength: strengthDraft,
                        } as never)
                      }
                    >
                      Update
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="sec-fixed-room" className="mono-label block text-[10px] text-zinc-400">
                    FIXED CLASSROOM (FOR SECTION)
                  </label>
                  <Combobox
                    aria-label="Fixed classroom for section"
                    value={selectedSection.fixedRoomId ?? ''}
                    allowClear
                    clearLabel="Use shared room pool"
                    placeholder="No fixed classroom (shared pool)"
                    searchPlaceholder="Search rooms..."
                    options={teachableRooms.map((r): ComboboxOption => {
                      const tooSmall =
                        typeof r.capacity === 'number' && r.capacity < selectedSection.strength;
                      return {
                        value: r._id,
                        label: r.name,
                        subtitle: `${formatRoomType(r.type)} · Cap ${r.capacity ?? 0}`,
                        disabled: tooSmall,
                        disabledReason: tooSmall ? `Cap ${r.capacity} < ${selectedSection.strength}` : undefined,
                      };
                    })}
                    onChange={(val) =>
                      onEnqueueOp({
                        type: 'setFixedRoom',
                        sectionId: selectedSection.sectionId,
                        roomId: val || null,
                      } as never)
                    }
                  />
                </div>
              </>
            ) : null}

            <div>
              <span className="mono-label text-[10px] text-zinc-400">SUMMARY</span>
              <p className="mt-0.5">{selectedNode?.summary ?? 'No node selected.'}</p>
            </div>
            <div>
              <span className="mono-label text-[10px] text-zinc-400">ACADEMIC SCOPE</span>
              <p className="mt-0.5 text-zinc-400">
                {state.scope.academicYear} · {state.scope.term} · {state.scope.semester}
              </p>
            </div>
          </div>
        )}

        {activeTab === 'Resources' && (
          <div className="space-y-3">
            {/* Add Subject from Library */}
            <div className="space-y-1.5 rounded-xl border border-white/10 bg-zinc-950/70 p-2.5">
              <div className="flex items-center justify-between">
                <span className="mono-label text-[10px] text-zinc-400">ADD SUBJECT FROM LIBRARY</span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={autoAssignBusy || state.subjects.length === 0}
                  onClick={onAutoAssign}
                  className="h-6 px-2 text-[11px]"
                >
                  <Wand2 className="mr-1 h-3 w-3" />
                  {autoAssignBusy ? 'Assigning...' : 'Auto-assign'}
                </Button>
              </div>
              <div className="flex gap-1.5">
                <div className="min-w-0 flex-1">
                  <Combobox
                    aria-label="Choose subject to add"
                    value={subjectToAdd}
                    onChange={setSubjectToAdd}
                    placeholder={
                      availableSubjectsToAdd.length === 0
                        ? 'All library subjects added'
                        : 'Select subject...'
                    }
                    searchPlaceholder="Search subjects..."
                    disabled={availableSubjectsToAdd.length === 0}
                    options={availableSubjectsToAdd.map((sub): ComboboxOption => ({
                      value: sub._id,
                      label: `${sub.code ?? ''} · ${sub.name}`,
                      subtitle: formatRoomType(sub.requiredRoomType),
                      meta: `${sub.periodsPerWeek ?? 0}p/wk`,
                    }))}
                  />
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!subjectToAdd}
                  onClick={() => {
                    const sub = subjectList.find((s) => s._id === subjectToAdd);
                    if (!sub) return;
                    onEnqueueOp({
                      type: 'addSubject',
                      subjectId: sub._id,
                      code: sub.code ?? sub.name.slice(0, 6).toUpperCase(),
                      name: sub.name,
                      periodsPerWeek: sub.periodsPerWeek ?? 3,
                      consecutivePeriods: sub.consecutivePeriods ?? 1,
                      requiredRoomType: sub.requiredRoomType ?? 'classroom',
                      requiredEquipment: sub.requiredEquipment ?? [],
                      isRequired: true,
                    } as never);
                    setSubjectToAdd('');
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="mono-label text-[10px] text-zinc-400">
                BLUEPRINT SUBJECTS ({state.subjects.length})
              </span>
            </div>

            {state.subjects.length === 0 ? (
              <p className="rounded-lg border border-dashed border-white/10 p-3 text-center text-zinc-400">
                No subjects added yet. Pick a subject above to assign faculty and rooms.
              </p>
            ) : (
              state.subjects.map((sub) => (
                <div
                  key={sub.subjectId}
                  className="space-y-2 rounded-xl border border-white/10 bg-zinc-950 p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-zinc-100">
                        {sub.code} · {sub.name}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        {sub.periodsPerWeek} periods/wk · {formatRoomType(sub.requiredRoomType)}
                      </div>
                    </div>
                    <button
                      type="button"
                      title={`Remove ${sub.name}`}
                      onClick={() =>
                        onEnqueueOp({
                          type: 'removeSubject',
                          subjectId: sub.subjectId,
                        } as never)
                      }
                      className="rounded p-1 text-zinc-500 hover:bg-white/5 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <span className="mono-label mb-1 block text-[9px] text-zinc-400">FACULTY</span>
                      <Combobox
                        aria-label={`Faculty for ${sub.name}`}
                        value={sub.assignedFacultyId ?? ''}
                        allowClear
                        clearLabel="Unassign faculty"
                        placeholder="Unassigned"
                        searchPlaceholder="Search faculty..."
                        options={[
                          ...facultyList
                            .filter((f) => !f.archivedAt && f.qualifiedSubjectIds?.includes(sub.subjectId))
                            .map((f): ComboboxOption => ({
                              value: f._id,
                              label: f.name,
                              subtitle: f.department ?? 'Faculty',
                              meta: `${f.workload?.maxPeriods ?? 20}p max`,
                              group: 'Qualified',
                            })),
                          ...facultyList
                            .filter((f) => !f.archivedAt && !f.qualifiedSubjectIds?.includes(sub.subjectId))
                            .map((f): ComboboxOption => ({
                              value: f._id,
                              label: f.name,
                              subtitle: f.department ?? 'Faculty',
                              group: 'Not eligible',
                              disabled: true,
                              disabledReason: 'Not qualified',
                            })),
                        ]}
                        onChange={(val) =>
                          onEnqueueOp({
                            type: 'assignFaculty',
                            subjectId: sub.subjectId,
                            facultyId: val || null,
                          } as never)
                        }
                      />
                    </div>

                    <div>
                      <span className="mono-label mb-1 block text-[9px] text-zinc-400">ROOM</span>
                      <Combobox
                        aria-label={`Room for ${sub.name}`}
                        value={sub.assignedRoomId ?? ''}
                        allowClear
                        clearLabel="Auto / shared pool"
                        placeholder="Auto / Pool"
                        searchPlaceholder="Search rooms..."
                        options={teachableRooms.map((r): ComboboxOption => {
                          const reqType = (sub.requiredRoomType ?? 'classroom').toLowerCase();
                          const rType = (r.type ?? 'classroom').toLowerCase();
                          const typeMatch = reqType === 'classroom' || rType === reqType;
                          return {
                            value: r._id,
                            label: r.name,
                            subtitle: `${formatRoomType(r.type)} · Cap ${r.capacity ?? 0}`,
                            group: typeMatch ? 'Compatible' : 'Other rooms',
                            disabled: !typeMatch,
                            disabledReason: !typeMatch ? 'Type mismatch' : undefined,
                          };
                        })}
                        onChange={(val) =>
                          onEnqueueOp({
                            type: 'assignRoom',
                            subjectId: sub.subjectId,
                            roomId: val || null,
                          } as never)
                        }
                      />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'Constraints' && (
          <div className="space-y-2">
            <span className="mono-label text-[10px] text-zinc-400">PROJECT OVERRIDES</span>
            {Object.entries(state.advanced).map(([k, v]) => (
              <div
                key={k}
                className="flex items-center justify-between rounded border border-white/10 bg-zinc-950 px-2.5 py-1.5"
              >
                <span className="text-zinc-400">{k}</span>
                <span className="font-mono text-zinc-200">{String(v)}</span>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'Checks' && (
          <div className="space-y-2">
            {selectedNode ? (
              <p className="text-zinc-400">
                Blocking: <strong className="text-red-400">{selectedNode.blockingCount}</strong> ·
                Warnings: <strong className="text-amber-400">{selectedNode.warningCount}</strong>
              </p>
            ) : null}
            <Link href={routes.project(projectId).validate()} className="block">
              <Button variant="secondary" size="sm" className="w-full">
                Open full validation
              </Button>
            </Link>
          </div>
        )}

        {activeTab === 'AI' && (
          <div className="space-y-3">
            {!aiAvailable ? (
              <p className="rounded-lg border border-white/10 bg-zinc-950 p-3 text-zinc-400">
                Slotly AI is not configured on this environment.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Add 2 sections (Sec A, Sec B)',
                    'Assign qualified faculty to subjects',
                    'Assign rooms to subjects',
                  ].map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => onAiInputChange(suggestion)}
                      className="rounded-full border border-white/15 bg-zinc-950 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-yellow-400/50 hover:text-white"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={3}
                  value={aiInput}
                  placeholder="Ask Slotly AI to add sections, assign faculty or rooms, or adjust periods..."
                  onChange={(e) => onAiInputChange(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && aiInput.trim() && !aiBusy) {
                      e.preventDefault();
                      onAiPrompt();
                    }
                  }}
                  className="w-full rounded-lg border border-white/15 bg-zinc-950 p-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-yellow-400/60 focus:outline-none"
                />
                <Button
                  variant="primary"
                  size="sm"
                  className="w-full"
                  disabled={aiBusy || !aiInput.trim()}
                  onClick={onAiPrompt}
                >
                  {aiBusy ? 'Thinking...' : 'Propose changes'}
                </Button>
                {aiError ? (
                  <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-red-300">
                    {aiError}
                  </p>
                ) : null}
                {proposal ? (
                  <div className="space-y-2.5 rounded-xl border border-yellow-400/40 bg-yellow-400/10 p-3">
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-yellow-400" />
                      <div className="space-y-1">
                        <p className="font-medium text-zinc-100">{proposal.summary}</p>
                        <p className="font-mono text-[10px] text-zinc-300">
                          {proposal.ops.length} proposed operation(s)
                        </p>
                      </div>
                    </div>
                    {proposal.checks.length > 0 ? (
                      <ul className="space-y-0.5 pl-5 text-[11px] text-zinc-300 list-disc">
                        {proposal.checks.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    ) : null}
                    <div className="flex gap-2">
                      <Button variant="primary" size="sm" disabled={aiBusy} onClick={onAiAccept}>
                        Accept &amp; apply
                      </Button>
                      <Button variant="secondary" size="sm" disabled={aiBusy} onClick={onAiReject}>
                        Reject
                      </Button>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
