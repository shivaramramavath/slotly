'use client';

import * as React from 'react';
import Link from 'next/link';
import type { BlueprintDocumentState, BlueprintOp } from '@slotly/ops';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Sliders,
  Trash2,
  Undo2,
  Wand2,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Combobox, type ComboboxOption } from '@/shared/ui/combobox';
import { routes } from '@/config/routes';
import type { ResourceRowDto } from '@/features/resources/api/resources.api';
import type { CanvasGraphNode } from '../api/canvas.api';
import { formatRoomType } from '../model/drop-rules';
import {
  computeAutoFillOps,
  computeResourceCoverageWarnings,
  FacultyPickerAdapter,
  getAncestorInheritedIds,
  getNodeOverrideSelection,
  RoomsPickerAdapter,
  SubjectsPickerAdapter,
  type ResourceSubTab,
} from '../model/resource-picker';
import { ResourcePickerList } from './ResourcePickerList';

export type InspectorTab = 'General' | 'Resources' | 'Constraints' | 'Checks';

type EnqueueOpFn = (op: Omit<BlueprintOp, 'opId' | 'schemaVersion' | 'actorId'>) => void;

export function RightInspector({
  projectId,
  collapsed,
  activeTab,
  selectedNode,
  allNodes = [],
  state,
  issueCount,
  facultyList,
  subjectList,
  roomList,
  autoAssignBusy,
  onToggleCollapse,
  onSelectTab,
  onEnqueueOp,
  onAutoAssign,
  onUndo,
}: {
  projectId: string;
  collapsed: boolean;
  activeTab: InspectorTab;
  selectedNode: CanvasGraphNode | null;
  allNodes?: CanvasGraphNode[];
  state: BlueprintDocumentState;
  issueCount: number;
  facultyList: ResourceRowDto[];
  subjectList: ResourceRowDto[];
  roomList: ResourceRowDto[];
  autoAssignBusy: boolean;
  onToggleCollapse: () => void;
  onSelectTab: (tab: InspectorTab) => void;
  onEnqueueOp: EnqueueOpFn;
  onAutoAssign: () => void;
  onUndo?: () => void;
}) {
  const [resourceSubTab, setResourceSubTab] = React.useState<ResourceSubTab>('subjects');
  const [assignBySubjectOpen, setAssignBySubjectOpen] = React.useState(false);
  const [autoAssignResult, setAutoAssignResult] = React.useState<string | null>(null);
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

  const nodeId = selectedNode?.id ?? 'inst';
  const inherited = React.useMemo(
    () => getAncestorInheritedIds(nodeId, allNodes, state.overrides),
    [nodeId, allNodes, state.overrides],
  );

  const subjectsAdapter = React.useMemo(
    () =>
      new SubjectsPickerAdapter(
        subjectList,
        state,
        inherited.isChildNode,
        (op) => onEnqueueOp(op as never),
      ),
    [subjectList, state, inherited.isChildNode, onEnqueueOp],
  );

  const facultyAdapter = React.useMemo(
    () =>
      new FacultyPickerAdapter(
        facultyList,
        state,
        nodeId,
        inherited.facultyIds,
        (op) => onEnqueueOp(op as never),
      ),
    [facultyList, state, nodeId, inherited.facultyIds, onEnqueueOp],
  );

  const roomsAdapter = React.useMemo(
    () =>
      new RoomsPickerAdapter(
        roomList,
        state,
        nodeId,
        inherited.roomIds,
        (op) => onEnqueueOp(op as never),
      ),
    [roomList, state, nodeId, inherited.roomIds, onEnqueueOp],
  );

  const activeResourceAdapter =
    resourceSubTab === 'subjects'
      ? subjectsAdapter
      : resourceSubTab === 'faculty'
        ? facultyAdapter
        : roomsAdapter;

  const nodeSelection = getNodeOverrideSelection(state.overrides, nodeId);
  const coverageWarnings = React.useMemo(
    () =>
      computeResourceCoverageWarnings(
        state,
        [...(nodeSelection.facultyIds ?? []), ...Array.from(inherited.facultyIds)],
        [...(nodeSelection.roomIds ?? []), ...Array.from(inherited.roomIds)],
        facultyList,
        roomList,
      ),
    [state, nodeSelection.facultyIds, nodeSelection.roomIds, inherited.facultyIds, inherited.roomIds, facultyList, roomList],
  );

  const totalIssueCount = issueCount + coverageWarnings.length;

  const tabs: Array<{ id: InspectorTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'General', label: 'General', icon: <Wrench className="h-4 w-4" /> },
    { id: 'Resources', label: 'Resources', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'Constraints', label: 'Constraints', icon: <Sliders className="h-4 w-4" /> },
    {
      id: 'Checks',
      label: 'Checks',
      icon: <AlertTriangle className="h-4 w-4" />,
      badge: totalIssueCount,
    },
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
            {t.label}
            {t.badge ? (
              <span className="ml-1 rounded bg-amber-500/20 px-1 font-mono text-[9px] text-amber-300">
                {t.badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3.5 text-xs">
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
          <div className="flex min-h-0 flex-1 flex-col gap-2.5">
            {/* Fixed Sub-tabs + Auto-assign */}
            <div className="flex shrink-0 items-center justify-between gap-2">
              <div role="tablist" aria-label="Resource categories" className="flex gap-1">
                {(
                  [
                    { id: 'subjects', label: 'Subjects', count: subjectsAdapter.getSelectedCount() },
                    { id: 'faculty', label: 'Faculty', count: facultyAdapter.getSelectedCount() },
                    { id: 'rooms', label: 'Rooms', count: roomsAdapter.getSelectedCount() },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    role="tab"
                    aria-selected={resourceSubTab === sub.id}
                    onClick={() => setResourceSubTab(sub.id)}
                    className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                      resourceSubTab === sub.id
                        ? 'border-white/35 bg-white/10 text-white'
                        : 'border-white/10 bg-zinc-950 text-zinc-400 hover:border-white/25 hover:text-zinc-200'
                    }`}
                  >
                    {sub.label}{' '}
                    <span className="font-mono text-[10px] text-zinc-400">({sub.count})</span>
                  </button>
                ))}
              </div>

              <Button
                size="sm"
                variant="secondary"
                disabled={autoAssignBusy || state.subjects.length === 0}
                onClick={() => {
                  const preferredDept = selectedNode?.label;
                  const localOps = computeAutoFillOps(state, facultyList, roomList, preferredDept);
                  if (localOps.length > 0) {
                    for (const op of localOps) {
                      onEnqueueOp(
                        op.type === 'assignFaculty'
                          ? ({
                              type: 'assignFaculty',
                              subjectId: op.subjectId,
                              facultyId: op.id,
                              source: 'auto',
                            } as never)
                          : ({
                              type: 'assignRoom',
                              subjectId: op.subjectId,
                              roomId: op.id,
                              source: 'auto',
                            } as never),
                      );
                    }
                    setAutoAssignResult(`Auto-filled ${localOps.length} assignment(s).`);
                  } else {
                    onAutoAssign();
                    setAutoAssignResult('Auto-assign completed.');
                  }
                }}
                className="h-7 shrink-0 px-2 text-[11px]"
              >
                <Wand2 className="mr-1 h-3 w-3" />
                {autoAssignBusy ? 'Assigning...' : 'Auto-assign'}
              </Button>
            </div>

            {autoAssignResult ? (
              <div className="flex shrink-0 items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-300">
                <span>{autoAssignResult}</span>
                <div className="flex items-center gap-1.5">
                  {onUndo ? (
                    <button
                      type="button"
                      onClick={() => {
                        onUndo();
                        setAutoAssignResult(null);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-emerald-400/40 px-1.5 py-0.5 text-[10px] hover:bg-emerald-500/20"
                    >
                      <Undo2 className="h-2.5 w-2.5" />
                      Undo
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setAutoAssignResult(null)}
                    className="text-[10px] text-emerald-400 hover:underline"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ) : null}

            {coverageWarnings.length > 0 ? (
              <div
                role="alert"
                className="shrink-0 space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-300"
              >
                {coverageWarnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            ) : null}

            {/* Scrollable Reusable Picker */}
            <ResourcePickerList adapter={activeResourceAdapter} />

            {/* Collapsed Optional Assign by Subject */}
            <div className="shrink-0 rounded-lg border border-white/10 bg-zinc-950/70">
              <button
                type="button"
                aria-expanded={assignBySubjectOpen}
                onClick={() => setAssignBySubjectOpen((v) => !v)}
                className="flex w-full items-center justify-between px-2.5 py-2 text-left text-[11px] font-medium text-zinc-300 hover:text-white"
              >
                <span>Assign by subject (optional · {state.subjects.length})</span>
                {assignBySubjectOpen ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>

              {assignBySubjectOpen ? (
                <div className="max-h-56 space-y-2 overflow-y-auto border-t border-white/10 p-2.5">
                  {state.subjects.length === 0 ? (
                    <p className="text-center text-[11px] text-zinc-500">
                      Select subjects above to pin faculty or rooms.
                    </p>
                  ) : (
                    state.subjects.map((sub) => (
                      <div
                        key={sub.subjectId}
                        className="space-y-1.5 rounded-lg border border-white/10 bg-zinc-950 p-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-[11px] font-medium text-zinc-100">
                              {sub.code} · {sub.name}
                            </div>
                            <div className="text-[10px] text-zinc-400">
                              {sub.periodsPerWeek}p/wk · {formatRoomType(sub.requiredRoomType)}
                            </div>
                          </div>
                          <button
                            type="button"
                            title={`Remove ${sub.name}`}
                            onClick={() => subjectsAdapter.toggleItem(sub.subjectId, false)}
                            className="rounded p-1 text-zinc-500 hover:bg-white/5 hover:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-1.5">
                          <Combobox
                            aria-label={`Faculty for ${sub.name}`}
                            value={sub.assignedFacultyId ?? ''}
                            allowClear
                            clearLabel="Unassign faculty"
                            placeholder="Faculty: Auto"
                            searchPlaceholder="Search faculty..."
                            options={[
                              ...facultyList
                                .filter(
                                  (f) =>
                                    !f.archivedAt &&
                                    f.qualifiedSubjectIds?.includes(sub.subjectId),
                                )
                                .map((f): ComboboxOption => ({
                                  value: f._id,
                                  label: f.name,
                                  subtitle: f.department ?? 'Faculty',
                                  meta: `${f.workload?.maxPeriods ?? 20}p max`,
                                  group: 'Qualified',
                                })),
                              ...facultyList
                                .filter(
                                  (f) =>
                                    !f.archivedAt &&
                                    !f.qualifiedSubjectIds?.includes(sub.subjectId),
                                )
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

                          <Combobox
                            aria-label={`Room for ${sub.name}`}
                            value={sub.assignedRoomId ?? ''}
                            allowClear
                            clearLabel="Auto / shared pool"
                            placeholder="Room: Auto"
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
                    ))
                  )}
                </div>
              ) : null}
            </div>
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
                Warnings:{' '}
                <strong className="text-amber-400">
                  {selectedNode.warningCount + coverageWarnings.length}
                </strong>
              </p>
            ) : null}
            {coverageWarnings.map((w, i) => (
              <div
                key={i}
                className="flex items-start gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-300"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{w}</span>
              </div>
            ))}
            <Link href={routes.project(projectId).validate()} className="block">
              <Button variant="secondary" size="sm" className="w-full">
                Open full validation
              </Button>
            </Link>
          </div>
        )}
      </div>
    </aside>
  );
}
