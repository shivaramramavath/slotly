'use client';

import * as React from 'react';
import type { BlueprintDocumentState, BlueprintOp } from '@slotly/ops';
import { CheckCircle2, Circle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { CanvasGraphNode } from '../../api/canvas.api';
import { pluralize } from '../../model/formatters';
import { computeSetupChecklist } from '../../model/inspector-models';
import type { ResourceSubTab } from '../../model/resource-picker';
import type { InspectorTab } from '../RightInspector';

type EnqueueOpFn = (op: Omit<BlueprintOp, 'opId' | 'schemaVersion' | 'actorId'>) => void;

export interface InspectorGeneralTabProps {
  selectedNode: CanvasGraphNode | null;
  allNodes: CanvasGraphNode[];
  state: BlueprintDocumentState;
  isInstitutionNode: boolean;
  isRoomEligibleNode: boolean;
  facultyCount: number;
  roomCount: number;
  onSelectTab: (tab: InspectorTab) => void;
  onSelectResourceSubTab: (sub: ResourceSubTab) => void;
  onEnqueueOp: EnqueueOpFn;
}

export function InspectorGeneralTab({
  selectedNode,
  allNodes,
  state,
  isInstitutionNode,
  isRoomEligibleNode,
  facultyCount,
  roomCount,
  onSelectTab,
  onSelectResourceSubTab,
  onEnqueueOp,
}: InspectorGeneralTabProps) {
  const [labelDraft, setLabelDraft] = React.useState('');
  const [strengthDraft, setStrengthDraft] = React.useState(60);
  const [yearDraft, setYearDraft] = React.useState(state.scope.academicYear);
  const [termDraft, setTermDraft] = React.useState(state.scope.term);
  const [semesterDraft, setSemesterDraft] = React.useState(state.scope.semester);
  const [scopeError, setScopeError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setYearDraft(state.scope.academicYear ?? '');
    setTermDraft(state.scope.term ?? '');
    setSemesterDraft(state.scope.semester ?? '');
  }, [state.scope.academicYear, state.scope.term, state.scope.semester]);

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

  const setupChecklist = React.useMemo(() => computeSetupChecklist(state), [state]);
  const totalWeeklyPeriods = React.useMemo(
    () => state.subjects.reduce((acc, s) => acc + s.periodsPerWeek, 0),
    [state.subjects],
  );

  return (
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
      ) : null}

      <div className="space-y-2 rounded-lg border border-white/10 bg-zinc-950/70 p-2.5">
        <span className="mono-label block text-[10px] text-zinc-400">ACADEMIC SCOPE</span>
        <div className="grid grid-cols-1 gap-2">
          <div>
            <label htmlFor="scope-year" className="block text-[10px] text-zinc-400">
              Academic year
            </label>
            <input
              id="scope-year"
              value={yearDraft}
              onChange={(e) => setYearDraft(e.target.value)}
              className="mt-0.5 h-7 w-full rounded border border-white/15 bg-zinc-950 px-2 text-xs text-zinc-100 focus:border-white/35 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <label htmlFor="scope-term" className="block text-[10px] text-zinc-400">
                Term
              </label>
              <input
                id="scope-term"
                value={termDraft}
                onChange={(e) => setTermDraft(e.target.value)}
                className="mt-0.5 h-7 w-full rounded border border-white/15 bg-zinc-950 px-2 text-xs text-zinc-100 focus:border-white/35 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="scope-semester" className="block text-[10px] text-zinc-400">
                Semester
              </label>
              <input
                id="scope-semester"
                value={semesterDraft}
                onChange={(e) => setSemesterDraft(e.target.value)}
                className="mt-0.5 h-7 w-full rounded border border-white/15 bg-zinc-950 px-2 text-xs text-zinc-100 focus:border-white/35 focus:outline-none"
              />
            </div>
          </div>
          {scopeError ? <p className="text-[11px] text-red-400">{scopeError}</p> : null}
          <Button
            size="sm"
            variant="secondary"
            disabled={
              yearDraft === state.scope.academicYear &&
              termDraft === state.scope.term &&
              semesterDraft === state.scope.semester
            }
            onClick={() => {
              if (!yearDraft.trim() || !termDraft.trim() || !semesterDraft.trim()) {
                setScopeError('Academic year, term, and semester are required.');
                return;
              }
              setScopeError(null);
              onEnqueueOp({
                type: 'setScope',
                scope: {
                  ...state.scope,
                  academicYear: yearDraft.trim(),
                  term: termDraft.trim(),
                  semester: semesterDraft.trim(),
                },
              } as never);
            }}
            className="h-7 w-full text-[11px]"
          >
            Save scope
          </Button>
        </div>
      </div>

      <div>
        <span className="mono-label mb-1.5 block text-[10px] text-zinc-400">
          BLUEPRINT SUMMARY
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            {
              label: pluralize(state.sections.length, 'section'),
              value: state.sections.length,
              onClick: () => onSelectTab('Checks'),
            },
            ...(!isInstitutionNode
              ? [
                  {
                    label: pluralize(state.subjects.length, 'subject'),
                    value: state.subjects.length,
                    onClick: () => {
                      onSelectResourceSubTab('subjects');
                      onSelectTab('Resources');
                    },
                  },
                  {
                    label: 'Faculty selected',
                    value: facultyCount,
                    onClick: () => {
                      onSelectResourceSubTab('faculty');
                      onSelectTab('Resources');
                    },
                  },
                ]
              : [
                  {
                    label: 'Departments',
                    value: allNodes.filter((n) => n.level === 'department').length,
                    onClick: () => onSelectTab('General'),
                  },
                ]),
            ...(isRoomEligibleNode
              ? [
                  {
                    label: 'Rooms assigned',
                    value: roomCount,
                    onClick: () => {
                      onSelectResourceSubTab('rooms');
                      onSelectTab('Resources');
                    },
                  },
                ]
              : []),
            {
              label: `${pluralize(totalWeeklyPeriods, 'period')}/wk`,
              value: totalWeeklyPeriods,
              onClick: () => onSelectTab('Constraints'),
            },
          ].map((card) => (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="rounded-lg border border-white/10 bg-zinc-950 p-2 text-left transition hover:border-white/25"
            >
              <div className="font-mono text-sm font-semibold text-zinc-100">{card.value}</div>
              <div className="truncate text-[10px] text-zinc-400">{card.label}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5 rounded-lg border border-white/10 bg-zinc-950/70 p-2.5">
        <span className="mono-label block text-[10px] text-zinc-400">SETUP PROGRESS</span>
        {setupChecklist.map((step) => (
          <button
            key={step.id}
            type="button"
            onClick={() => onSelectTab(step.targetTab)}
            className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-[11px] text-zinc-300 hover:bg-white/5"
          >
            {step.done ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            ) : (
              <Circle className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            )}
            <span className={step.done ? 'text-zinc-200' : 'text-zinc-400'}>{step.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
