'use client';

import * as React from 'react';
import type { BlueprintDocumentState, BlueprintOp } from '@slotly/ops';
import { AlertTriangle, ChevronDown, ChevronRight, Trash2, Undo2, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Combobox, type ComboboxOption } from '@/shared/ui/combobox';
import type { ResourceRowDto } from '@/features/resources/api/resources.api';
import type { CanvasGraphNode } from '../../api/canvas.api';
import { formatRoomType } from '../../model/drop-rules';
import {
  computeAutoFillOps,
  type FacultyPickerAdapter,
  type IResourcePickerAdapter,
  type ResourceSubTab,
  type RoomsPickerAdapter,
  type SubjectsPickerAdapter,
} from '../../model/resource-picker';
import { ResourcePickerList } from '../ResourcePickerList';

type EnqueueOpFn = (op: Omit<BlueprintOp, 'opId' | 'schemaVersion' | 'actorId'>) => void;

export interface InspectorResourcesTabProps {
  selectedNode: CanvasGraphNode | null;
  state: BlueprintDocumentState;
  facultyList: ResourceRowDto[];
  roomList: ResourceRowDto[];
  autoAssignBusy: boolean;
  effectiveResourceSubTab: ResourceSubTab;
  isRoomEligibleNode: boolean;
  showRoomInventoryTab: boolean;
  subjectsAdapter: SubjectsPickerAdapter;
  facultyAdapter: FacultyPickerAdapter;
  roomsAdapter: RoomsPickerAdapter;
  activeResourceAdapter: IResourcePickerAdapter;
  coverageWarnings: string[];
  onSelectResourceSubTab: (sub: ResourceSubTab) => void;
  onEnqueueOp: EnqueueOpFn;
  onAutoAssign: () => void;
  onUndo?: () => void;
}

export function InspectorResourcesTab({
  selectedNode,
  state,
  facultyList,
  roomList,
  autoAssignBusy,
  effectiveResourceSubTab,
  isRoomEligibleNode,
  showRoomInventoryTab,
  subjectsAdapter,
  facultyAdapter,
  roomsAdapter,
  activeResourceAdapter,
  coverageWarnings,
  onSelectResourceSubTab,
  onEnqueueOp,
  onAutoAssign,
  onUndo,
}: InspectorResourcesTabProps) {
  const [assignBySubjectOpen, setAssignBySubjectOpen] = React.useState(false);
  const [autoAssignResult, setAutoAssignResult] = React.useState<string | null>(null);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5">
      {selectedNode?.level === 'department' ? (
        <div className="shrink-0 rounded-lg border border-white/10 bg-zinc-950/70 px-2.5 py-1.5 text-[11px] text-zinc-400">
          Department owns Faculty, Subjects, and Room inventory inherited by descendants.
        </div>
      ) : effectiveResourceSubTab === 'rooms' && !isRoomEligibleNode ? (
        <div className="shrink-0 rounded-lg border border-white/10 bg-zinc-950/70 px-2.5 py-1.5 text-[11px] text-zinc-400">
          Inherited room availability. Actual room allocation is configured on Section &amp; Batch nodes.
        </div>
      ) : null}

      <div className="flex shrink-0 items-center justify-between gap-2">
        <div role="tablist" aria-label="Resource categories" className="flex gap-1">
          {(
            [
              { id: 'subjects', label: 'Subjects', count: subjectsAdapter.getSelectedCount() },
              { id: 'faculty', label: 'Faculty', count: facultyAdapter.getSelectedCount() },
              ...(showRoomInventoryTab
                ? [{ id: 'rooms' as const, label: 'Rooms', count: roomsAdapter.getSelectedCount() }]
                : []),
            ] as const
          ).map((sub) => (
            <button
              key={sub.id}
              type="button"
              role="tab"
              aria-selected={effectiveResourceSubTab === sub.id}
              onClick={() => onSelectResourceSubTab(sub.id)}
              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                effectiveResourceSubTab === sub.id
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
                onEnqueueOp({
                  type: 'assignFaculty',
                  subjectId: op.subjectId,
                  facultyId: op.id,
                  source: 'auto',
                } as never);
              }
              setAutoAssignResult(`Auto-filled ${localOps.length} faculty assignment(s).`);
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

      <ResourcePickerList adapter={activeResourceAdapter} />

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
                Select subjects above to pin faculty.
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
                            (f) => !f.archivedAt && f.qualifiedSubjectIds?.includes(sub.subjectId),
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
                            (f) => !f.archivedAt && !f.qualifiedSubjectIds?.includes(sub.subjectId),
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
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
