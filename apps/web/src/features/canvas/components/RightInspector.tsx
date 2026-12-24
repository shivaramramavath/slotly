'use client';

import * as React from 'react';
import type { BlueprintDocumentState, BlueprintOp } from '@slotly/ops';
import {
  AlertTriangle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Sliders,
  Wrench,
} from 'lucide-react';
import type { ResourceRowDto } from '@/features/resources/api/resources.api';
import type { CanvasGraphNode } from '../api/canvas.api';
import { runBlueprintChecks } from '../model/inspector-models';
import {
  computeResourceCoverageWarnings,
  FacultyPickerAdapter,
  getAncestorInheritedIds,
  getNodeOverrideSelection,
  RoomsPickerAdapter,
  SubjectsPickerAdapter,
  type ResourceSubTab,
} from '../model/resource-picker';
import { InspectorChecksTab } from './inspector/InspectorChecksTab';
import { InspectorConstraintsTab } from './inspector/InspectorConstraintsTab';
import { InspectorGeneralTab } from './inspector/InspectorGeneralTab';
import { InspectorResourcesTab } from './inspector/InspectorResourcesTab';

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
  const [checkTick, setCheckTick] = React.useState(0);

  const nodeId = selectedNode?.id ?? 'inst';
  const isInstitutionNode = !selectedNode || selectedNode.level === 'institution';
  const effectiveActiveTab: InspectorTab =
    isInstitutionNode && activeTab === 'Resources' ? 'General' : activeTab;
  const isRoomEligibleNode =
    selectedNode?.level === 'section' || selectedNode?.level === 'batch';
  const showRoomInventoryTab = !isInstitutionNode;
  const effectiveResourceSubTab: ResourceSubTab =
    !showRoomInventoryTab && resourceSubTab === 'rooms' ? 'subjects' : resourceSubTab;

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
        selectedNode?.level ?? 'section',
      ),
    [roomList, state, nodeId, inherited.roomIds, onEnqueueOp, selectedNode?.level],
  );

  const activeResourceAdapter =
    effectiveResourceSubTab === 'subjects'
      ? subjectsAdapter
      : effectiveResourceSubTab === 'faculty'
        ? facultyAdapter
        : roomsAdapter;

  const nodeSelection = getNodeOverrideSelection(state.overrides, nodeId);
  const selectedFacultyIds = React.useMemo(
    () => [...(nodeSelection.facultyIds ?? []), ...Array.from(inherited.facultyIds)],
    [nodeSelection.facultyIds, inherited.facultyIds],
  );
  const selectedRoomIds = React.useMemo(
    () => [...(nodeSelection.roomIds ?? []), ...Array.from(inherited.roomIds)],
    [nodeSelection.roomIds, inherited.roomIds],
  );

  const coverageWarnings = React.useMemo(
    () =>
      computeResourceCoverageWarnings(
        state,
        selectedFacultyIds,
        selectedRoomIds,
        facultyList,
        roomList,
      ),
    [state, selectedFacultyIds, selectedRoomIds, facultyList, roomList],
  );

  const checkItems = React.useMemo(() => {
    void checkTick;
    return runBlueprintChecks({
      state,
      nodeId,
      nodeLevel: selectedNode?.level,
      nodeStrength: selectedNode?.strength,
      selectedFacultyIds,
      selectedRoomIds,
      facultyList,
      roomList,
    });
  }, [
    checkTick,
    state,
    nodeId,
    selectedNode?.level,
    selectedNode?.strength,
    selectedFacultyIds,
    selectedRoomIds,
    facultyList,
    roomList,
  ]);

  const blockingChecks = React.useMemo(
    () => checkItems.filter((c) => c.severity === 'blocking'),
    [checkItems],
  );
  const warningChecks = React.useMemo(
    () => checkItems.filter((c) => c.severity === 'warning'),
    [checkItems],
  );

  const tabs: Array<{ id: InspectorTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'General', label: 'General', icon: <Wrench className="h-4 w-4" /> },
    ...(!isInstitutionNode
      ? [{ id: 'Resources' as const, label: 'Resources', icon: <BookOpen className="h-4 w-4" /> }]
      : []),
    { id: 'Constraints', label: 'Constraints', icon: <Sliders className="h-4 w-4" /> },
    {
      id: 'Checks',
      label: 'Checks',
      icon: <AlertTriangle className="h-4 w-4" />,
      badge: issueCount,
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
          aria-label="Expand inspector"
          onClick={onToggleCollapse}
          className="rounded p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="h-px w-6 bg-white/10" />
        {tabs.map((t) => {
          const isActive = effectiveActiveTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              title={t.label}
              aria-label={t.label}
              aria-pressed={isActive}
              onClick={() => {
                onSelectTab(t.id);
                onToggleCollapse();
              }}
              className={`relative rounded p-2 transition ${
                isActive
                  ? 'bg-white/15 text-white ring-1 ring-white/25'
                  : 'text-zinc-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              {t.icon}
              {t.badge ? (
                <span className="absolute -right-0.5 -top-0.5 rounded-full bg-amber-500 px-1 font-mono text-[9px] font-bold text-black">
                  {t.badge}
                </span>
              ) : null}
            </button>
          );
        })}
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
              effectiveActiveTab === t.id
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
        {effectiveActiveTab === 'General' ? (
          <InspectorGeneralTab
            selectedNode={selectedNode}
            allNodes={allNodes}
            state={state}
            isInstitutionNode={isInstitutionNode}
            isRoomEligibleNode={isRoomEligibleNode}
            facultyCount={facultyAdapter.getSelectedCount()}
            roomCount={roomsAdapter.getSelectedCount()}
            onSelectTab={onSelectTab}
            onSelectResourceSubTab={setResourceSubTab}
            onEnqueueOp={onEnqueueOp}
          />
        ) : null}

        {effectiveActiveTab === 'Resources' && !isInstitutionNode ? (
          <InspectorResourcesTab
            selectedNode={selectedNode}
            state={state}
            facultyList={facultyList}
            roomList={roomList}
            autoAssignBusy={autoAssignBusy}
            effectiveResourceSubTab={effectiveResourceSubTab}
            isRoomEligibleNode={isRoomEligibleNode}
            showRoomInventoryTab={showRoomInventoryTab}
            subjectsAdapter={subjectsAdapter}
            facultyAdapter={facultyAdapter}
            roomsAdapter={roomsAdapter}
            activeResourceAdapter={activeResourceAdapter}
            coverageWarnings={coverageWarnings}
            onSelectResourceSubTab={setResourceSubTab}
            onEnqueueOp={onEnqueueOp}
            onAutoAssign={onAutoAssign}
            onUndo={onUndo}
          />
        ) : null}

        {effectiveActiveTab === 'Constraints' ? (
          <InspectorConstraintsTab nodeId={nodeId} state={state} onEnqueueOp={onEnqueueOp} />
        ) : null}

        {effectiveActiveTab === 'Checks' ? (
          <InspectorChecksTab
            projectId={projectId}
            blockingChecks={blockingChecks}
            warningChecks={warningChecks}
            onRecheck={() => setCheckTick((t) => t + 1)}
            onFix={(tab, subTab) => {
              if (subTab) setResourceSubTab(subTab);
              onSelectTab(tab);
            }}
          />
        ) : null}
      </div>
    </aside>
  );
}
