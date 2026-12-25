'use client';

import * as React from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { canDropUnderParent, type BlueprintDocumentState, type HierarchyLevelKey } from '@slotly/ops';
import { getFirstValidParent, resolveDropParent } from '../model/drop-rules';
import {
  computeSelectedPathEdgeIds,
  computeSkippedLevels,
  type EdgeStyleMode,
} from '../model/edge-path';
import type { HierarchyEdgeData } from './HierarchyEdge';
import { useToast } from '@/components/ui/toast';
import { routes } from '@/config/routes';
import { apiFetch } from '@/shared/api/api-client';
import { LoadingState } from '@/shared/data-states/LoadingState';
import { CanvasErrorBoundary } from '@/shared/data-states/CanvasErrorBoundary';
import { useRenderLoopGuard } from '@/shared/hooks/useRenderLoopGuard';
import { CanvasSkeleton } from '@/shared/ui/skeletons';
import type { ResourceRowDto } from '@/features/resources/api/resources.api';
import { useBlueprintStore } from '@/features/blueprint';
import {
  fetchCanvasGraph,
  saveCanvasAsTemplate,
  saveCanvasLayout,
  validateCanvasBlueprint,
  type CanvasGraphEdge,
  type CanvasGraphNode,
  type CanvasGraphResponse,
} from '../api/canvas.api';
import { computeTidyTreePositions, filterCollapsedSubtrees } from '../model/auto-layout';
import {
  buildPasteOps,
  copyNodesToClipboard,
  type CanvasClipboardPayload,
} from '../model/canvas-clipboard';
import { LayoutHistoryManager } from '../model/layout-history';
import { useCanvasKeyboardShortcuts } from '../hooks/useCanvasKeyboardShortcuts';
import { BottomToolbar } from './BottomToolbar';
import { CanvasContextMenu, type ContextMenuTarget } from './CanvasContextMenu';
import { DeleteConfirmDialog } from './DeleteConfirmDialog';
import { MultiSelectToolbar } from './MultiSelectToolbar';
import { ShortcutsDialog } from './ShortcutsDialog';
import { AiAssistantDrawer, type AiChatMessage } from './AiAssistantDrawer';
import { LevelBandsLayer } from './LevelBandsLayer';
import { buildNodeBreadcrumb, computeLevelBands } from '../model/formatters';
import {
  cancelAiRun,
  deleteAiThread,
  fetchAiBudget,
  fetchAiThreads,
  fetchThreadMessages,
  parseAiAttachment,
  streamAiChat,
  submitAiFeedback,
  type AiAttachmentParseDto,
  type AiStreamStep,
  type AiThreadDto,
} from '@/features/ai-assistant/api/ai-stream.api';
import { CanvasHeader } from './CanvasHeader';
import { CanvasEmptyState, ReadinessCard } from './CanvasOverlays';
import { HierarchyEdge } from './HierarchyEdge';
import { HierarchyNodeCard, type HierarchyNodeData } from './HierarchyNodeCard';
import { LevelRail } from './LevelRail';
import { RightInspector, type InspectorTab } from './RightInspector';

const NODE_TYPES = { hierarchyNode: HierarchyNodeCard };
const EDGE_TYPES = { hierarchyEdge: HierarchyEdge };

function CanvasWorkspaceInner() {
  useRenderLoopGuard('CanvasWorkspaceInner');
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { pushToast } = useToast();
  const rf = useReactFlow();
  const store = useBlueprintStore();

  const [graph, setGraph] = React.useState<CanvasGraphResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = React.useState<string | null>('inst');
  const [selectedEdgeId, setSelectedEdgeId] = React.useState<string | null>(null);
  const [clipboard, setClipboard] = React.useState<CanvasClipboardPayload | null>(null);
  const layoutHistoryRef = React.useRef(new LayoutHistoryManager());
  const [snapToGrid, setSnapToGrid] = React.useState(true);
  const [canvasLocked, setCanvasLocked] = React.useState(false);
  const [spacePanning, setSpacePanning] = React.useState(false);
  const [renamingNodeId, setRenamingNodeId] = React.useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
  const [contextMenu, setContextMenu] = React.useState<ContextMenuTarget | null>(null);
  const [deleteConfirm, setDeleteConfirm] = React.useState<{
    ids: string[];
    labels: string[];
    dependentCount: number;
  } | null>(null);
  const [collapsedIds, setCollapsedIds] = React.useState<Set<string>>(() => new Set());
  const [panelCollapsed, setPanelCollapsed] = React.useState(false);
  const [inspectorTab, setInspectorTab] = React.useState<InspectorTab>('Resources');
  const [toolMode, setToolMode] = React.useState<'select' | 'pan'>('select');
  const [lockRows, setLockRows] = React.useState(false);
  const [edgeMode, setEdgeMode] = React.useState<EdgeStyleMode>('curved');
  const [draggingLevel, setDraggingLevel] = React.useState<HierarchyLevelKey | null>(null);
  const [hoveredLevel, setHoveredLevel] = React.useState<HierarchyLevelKey | null>(null);
  const [zoomPercent, setZoomPercent] = React.useState(100);
  const [rfNodesState, setRfNodesState] = React.useState<Node[]>([]);
  const draggingNodeIdsRef = React.useRef<Set<string>>(new Set());
  const preDragPositionsRef = React.useRef<Record<string, { x: number; y: number }>>({});
  const didInitialFitRef = React.useRef(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');

  const [aiOpen, setAiOpen] = React.useState(false);
  const [aiAvailable, setAiAvailable] = React.useState(true);
  const [aiInput, setAiInput] = React.useState('');
  const [aiBusy, setAiBusy] = React.useState(false);
  const [aiError, setAiError] = React.useState<string | null>(null);
  const [aiErrorCode, setAiErrorCode] = React.useState<string | null>(null);
  const [aiMessages, setAiMessages] = React.useState<AiChatMessage[]>([]);
  const [aiSteps, setAiSteps] = React.useState<AiStreamStep[]>([]);
  const [aiThreadId, setAiThreadId] = React.useState<string | undefined>(undefined);
  const [aiThreads, setAiThreads] = React.useState<AiThreadDto[]>([]);
  const [aiBudgetPercent, setAiBudgetPercent] = React.useState<number | null>(null);
  const [aiAttachment, setAiAttachment] = React.useState<AiAttachmentParseDto | null>(null);
  const [aiLastPrompt, setAiLastPrompt] = React.useState<string | null>(null);
  const [aiContextNodeId, setAiContextNodeId] = React.useState<string | null>(null);
  const aiAbortRef = React.useRef<AbortController | null>(null);
  const aiRunIdRef = React.useRef<string | null>(null);
  const [autoAssignBusy, setAutoAssignBusy] = React.useState(false);
  const [validating, setValidating] = React.useState(false);
  const [facultyList, setFacultyList] = React.useState<ResourceRowDto[]>([]);
  const [subjectList, setSubjectList] = React.useState<ResourceRowDto[]>([]);
  const [roomList, setRoomList] = React.useState<ResourceRowDto[]>([]);

  const containerRef = React.useRef<HTMLDivElement>(null);

  const reloadGraph = React.useCallback(async (bpId: string) => {
    const g = await fetchCanvasGraph(bpId);
    setGraph(g);
    return g;
  }, []);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    apiFetch<{ available: boolean }>('/ai/status')
      .then((s) => active && setAiAvailable(s.available))
      .catch(() => active && setAiAvailable(false));

    Promise.all([
      apiFetch<ResourceRowDto[]>('/resources/faculty'),
      apiFetch<ResourceRowDto[]>('/resources/subject'),
      apiFetch<ResourceRowDto[]>('/resources/room'),
    ])
      .then(([fac, sub, rm]) => {
        if (!active) return;
        setFacultyList(fac);
        setSubjectList(sub);
        setRoomList(rm);
      })
      .catch(() => undefined);

    apiFetch<{ project: { _id: string; blueprintId: string } }>(`/projects/${params.id}`)
      .then(async (res) => {
        const bpId = res.project.blueprintId;
        const [bp, g] = await Promise.all([
          apiFetch<{ rev: number; state: BlueprintDocumentState }>(`/blueprints/${bpId}`),
          fetchCanvasGraph(bpId),
        ]);
        if (!active) return;
        setGraph(g);
        setCollapsedIds(new Set(g.collapsedNodeIds));
        useBlueprintStore.getState().init(bpId, bp.state, bp.rev);
        useBlueprintStore.getState().connectSocket(bpId);
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : 'Unable to load canvas');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      useBlueprintStore.getState().disconnectSocket();
    };
  }, [params.id]);

  // Refresh derived graph view whenever blueprint revision advances
  React.useEffect(() => {
    if (!store.blueprintId || !graph) return;
    if (store.rev !== graph.rev) {
      void reloadGraph(store.blueprintId).catch(() => undefined);
    }
  }, [store.rev, store.blueprintId, graph, reloadGraph]);

  const handleAddNode = React.useCallback(
    (level: HierarchyLevelKey, parentId: string) => {
      const id = `${level}_${Date.now()}`;
      const count = (graph?.nodes.filter((n) => n.level === level).length ?? 0) + 1;
      const label = `${level.charAt(0).toUpperCase() + level.slice(1)} ${count}`;
      if (level === 'section' && parentId === 'inst') {
        store.enqueueOp({
          type: 'addSection',
          sectionId: id,
          name: `Section ${String.fromCharCode(64 + count)}`,
          strength: 60,
        });
      } else {
        store.enqueueOp({
          type: 'addHierarchyNode',
          nodeId: id,
          level: level as Exclude<HierarchyLevelKey, 'institution'>,
          label,
          parentId,
          ...(level === 'section' ? { strength: 60 } : {}),
        });
      }
      setSelectedNodeId(id);
    },
    [graph?.nodes, store],
  );

  const handleAddChild = React.useCallback(
    (parentId: string, parentLevel: HierarchyLevelKey) => {
      const nextLevel =
        graph?.levels.find((l) => l.enabled && l.allowedParents.includes(parentLevel))?.key ??
        'section';
      handleAddNode(nextLevel, parentId);
    },
    [graph?.levels, handleAddNode],
  );

  const handleDuplicate = React.useCallback(
    (nodeId: string) => {
      const node = graph?.nodes.find((n) => n.id === nodeId);
      if (!node) return;
      const newId = `${node.level}_${Date.now()}`;
      store.enqueueOp({
        type: 'duplicateHierarchyNode',
        sourceNodeId: nodeId,
        newNodeId: newId,
        newLabel: `${node.label} Copy`,
      });
      setSelectedNodeId(newId);
    },
    [graph?.nodes, store],
  );

  const handleDelete = React.useCallback(
    (nodeId: string) => {
      if (nodeId === 'inst' || canvasLocked) return;
      const target = graph?.nodes.find((n) => n.id === nodeId);
      const dependentCount = (graph?.nodes ?? []).filter((n) => n.parentId === nodeId).length;
      if (dependentCount > 0) {
        setDeleteConfirm({
          ids: [nodeId],
          labels: [target?.label ?? nodeId],
          dependentCount,
        });
        return;
      }
      store.enqueueOp({ type: 'removeHierarchyNode', nodeId });
      if (selectedNodeId === nodeId) setSelectedNodeId('inst');
    },
    [canvasLocked, graph?.nodes, selectedNodeId, store],
  );

  const executeDeleteIds = React.useCallback(
    (ids: string[]) => {
      const deletable = ids.filter((id) => id !== 'inst');
      for (const id of deletable) {
        store.enqueueOp({ type: 'removeHierarchyNode', nodeId: id });
      }
      if (selectedNodeId && deletable.includes(selectedNodeId)) {
        setSelectedNodeId('inst');
      }
      setDeleteConfirm(null);
    },
    [selectedNodeId, store],
  );

  const requestDeleteNodes = React.useCallback(
    (ids: string[]) => {
      if (canvasLocked) return;
      const deletable = ids.filter((id) => id !== 'inst');
      if (deletable.length === 0) return;
      const idSet = new Set(deletable);
      const dependentCount = (graph?.nodes ?? []).filter(
        (n) => n.parentId && idSet.has(n.parentId) && !idSet.has(n.id),
      ).length;
      if (dependentCount > 0) {
        const labels = deletable.map(
          (id) => graph?.nodes.find((n) => n.id === id)?.label ?? id,
        );
        setDeleteConfirm({ ids: deletable, labels, dependentCount });
        return;
      }
      executeDeleteIds(deletable);
    },
    [canvasLocked, executeDeleteIds, graph?.nodes],
  );

  const handleRename = React.useCallback(
    (nodeId: string, nextLabel: string) => {
      store.enqueueOp({ type: 'renameHierarchyNode', nodeId, label: nextLabel });
    },
    [store],
  );

  const handleToggleCollapse = React.useCallback((nodeId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  }, []);

  const handleAutoLayout = React.useCallback(async () => {
    if (!graph) return;
    const positions = computeTidyTreePositions(graph.nodes);
    setGraph((g) => (g ? { ...g, positions } : g));
    await saveCanvasLayout(graph.blueprintId, positions).catch(() => undefined);
    setTimeout(() => void rf.fitView({ padding: 0.2, duration: 250 }), 40);
  }, [graph, rf]);

  const handleUndo = React.useCallback(async () => {
    if (layoutHistoryRef.current.canUndo() && graph) {
      const restored = layoutHistoryRef.current.undo();
      if (restored) {
        const nextPos = { ...graph.positions, ...restored };
        setGraph((g) => (g ? { ...g, positions: nextPos } : g));
        void saveCanvasLayout(graph.blueprintId, nextPos).catch(() => undefined);
        return;
      }
    }
    if (!store.blueprintId) return;
    const res = await apiFetch<{ rev: number; state: BlueprintDocumentState }>(
      `/blueprints/${store.blueprintId}/undo`,
      { method: 'POST' },
    );
    useBlueprintStore.getState().init(store.blueprintId, res.state, res.rev);
  }, [graph, store.blueprintId]);

  const handleRedo = React.useCallback(async () => {
    if (layoutHistoryRef.current.canRedo() && graph) {
      const restored = layoutHistoryRef.current.redo();
      if (restored) {
        const nextPos = { ...graph.positions, ...restored };
        setGraph((g) => (g ? { ...g, positions: nextPos } : g));
        void saveCanvasLayout(graph.blueprintId, nextPos).catch(() => undefined);
        return;
      }
    }
    if (!store.blueprintId) return;
    const res = await apiFetch<{ rev: number; state: BlueprintDocumentState }>(
      `/blueprints/${store.blueprintId}/redo`,
      { method: 'POST' },
    );
    useBlueprintStore.getState().init(store.blueprintId, res.state, res.rev);
  }, [graph, store.blueprintId]);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem('slotly:canvas-edge-mode');
      if (saved === 'rounded-tree' || saved === 'straight' || saved === 'curved') {
        setEdgeMode(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleEdgeModeChange = React.useCallback((next: EdgeStyleMode) => {
    setEdgeMode(next);
    try {
      window.localStorage.setItem('slotly:canvas-edge-mode', next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const { visibleNodes, visibleEdges, fallbackPos } = React.useMemo(() => {
    if (!graph) {
      return {
        visibleNodes: [] as CanvasGraphNode[],
        visibleEdges: [] as CanvasGraphEdge[],
        fallbackPos: {} as Record<string, { x: number; y: number }>,
      };
    }
    const filtered = filterCollapsedSubtrees(graph.nodes, graph.edges, collapsedIds);
    return {
      visibleNodes: filtered.visibleNodes,
      visibleEdges: filtered.visibleEdges,
      fallbackPos: computeTidyTreePositions(filtered.visibleNodes),
    };
  }, [graph, collapsedIds]);

  const derivedNodes = React.useMemo(() => {
    if (!graph) return [] as Node[];
    const levelLabelMap = new Map(graph.levels.map((l) => [l.key, l.label]));
    const enabledLevels = graph.levels.filter((l) => l.enabled);

    // Precompute descendant section count per node
    const childrenByParent = new Map<string, CanvasGraphNode[]>();
    for (const node of graph.nodes) {
      if (node.parentId) {
        const list = childrenByParent.get(node.parentId) ?? [];
        list.push(node);
        childrenByParent.set(node.parentId, list);
      }
    }
    const countSectionsUnder = (node: CanvasGraphNode): number => {
      if (node.level === 'section') return 1;
      let total = 0;
      const stack = [...(childrenByParent.get(node.id) ?? [])];
      while (stack.length > 0) {
        const cur = stack.pop()!;
        if (cur.level === 'section') total += 1;
        const kids = childrenByParent.get(cur.id);
        if (kids) stack.push(...kids);
      }
      return total;
    };

    const nodes: Node[] = visibleNodes.map((n) => {
      const childLevel = enabledLevels.find(
        (lvl) => lvl.key !== n.level && canDropUnderParent(lvl.key, n.level, graph.levels),
      );
      const nodeOverrides = store.state.overrides?.[n.id] as { subjectIds?: string[] } | undefined;
      const overrideSubjects = nodeOverrides?.subjectIds;
      const subjectCount =
        n.id === 'inst'
          ? store.state.subjects.length
          : Array.isArray(overrideSubjects)
            ? overrideSubjects.length
            : store.state.subjects.length;

      return {
        id: n.id,
        type: 'hierarchyNode',
        position: graph.positions[n.id] ?? fallbackPos[n.id] ?? { x: 80, y: 40 },
        selected: selectedNodeId === n.id,
        data: {
          ...n,
          levelLabel: levelLabelMap.get(n.level) ?? n.level,
          nextChildLabel: childLevel?.label,
          sectionCount: n.id === 'inst' ? store.state.sections.length : countSectionsUnder(n),
          subjectCount,
          collapsed: collapsedIds.has(n.id),
          dimmed: hoveredLevel !== null && n.level !== hoveredLevel,
          isRenaming: renamingNodeId === n.id,
          onRenameCancel: () => setRenamingNodeId(null),
          dropHighlight: draggingLevel
            ? canDropUnderParent(draggingLevel, n.level, graph.levels)
              ? 'valid'
              : 'invalid'
            : null,
          onAddChild: handleAddChild,
          onDuplicate: handleDuplicate,
          onToggleCollapse: handleToggleCollapse,
          onDelete: handleDelete,
          onRename: handleRename,
        } satisfies HierarchyNodeData as unknown as Record<string, unknown>,
      };
    });

    return nodes;
  }, [
    graph,
    visibleNodes,
    fallbackPos,
    collapsedIds,
    selectedNodeId,
    hoveredLevel,
    renamingNodeId,
    draggingLevel,
    store.state.sections.length,
    store.state.subjects.length,
    store.state.overrides,
    handleAddChild,
    handleDuplicate,
    handleToggleCollapse,
    handleDelete,
    handleRename,
  ]);

  const rfEdges = React.useMemo(() => {
    if (!graph) return [] as Edge[];
    const nodeById = new Map(visibleNodes.map((n) => [n.id, n]));
    const selectedPathIds = computeSelectedPathEdgeIds(visibleEdges, visibleNodes, selectedNodeId);
    const livePosMap = new Map(rfNodesState.map((n) => [n.id, n.position]));
    const getNodePos = (id: string) =>
      livePosMap.get(id) ?? graph.positions[id] ?? fallbackPos[id] ?? { x: 80, y: 40 };

    // Shared sibling bus Y per parent so sibling branches align horizontally
    const busYByParent = new Map<string, number>();
    const childrenByParent = new Map<string, string[]>();
    for (const e of visibleEdges) {
      const arr = childrenByParent.get(e.source) ?? [];
      arr.push(e.target);
      childrenByParent.set(e.source, arr);
    }
    for (const [parentId, childIds] of childrenByParent.entries()) {
      const parentBottom = getNodePos(parentId).y + 96;
      const minChildTop = Math.min(...childIds.map((cid) => getNodePos(cid).y));
      if (minChildTop > parentBottom + 12) {
        busYByParent.set(parentId, parentBottom + (minChildTop - parentBottom) * 0.5);
      }
    }

    const simplified = visibleEdges.length > 60 || zoomPercent < 55;

    const edges: Edge[] = visibleEdges.map((e) => {
      const parentNode = nodeById.get(e.source);
      const childNode = nodeById.get(e.target);
      const skippedLevels =
        parentNode && childNode
          ? computeSkippedLevels(parentNode.level, childNode.level, graph.levels).map((l) => ({
              key: l.key,
              label: l.label,
            }))
          : [];
      const isSelectedPath = selectedPathIds.has(e.id);
      const isDimmed = Boolean(selectedNodeId && selectedPathIds.size > 0 && !isSelectedPath);

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'hierarchyEdge',
        data: {
          optional: e.optional,
          skippedLevels,
          childStatus: childNode?.status,
          parentLabel: parentNode?.label,
          childLabel: childNode?.label,
          relationshipText: e.optional
            ? 'Optional level · inherits scope & defaults'
            : 'Required · inherits scope & defaults',
          isSelectedPath,
          isDimmed,
          simplified,
          busY: busYByParent.get(e.source),
          edgeMode,
          onOpenAddSkipped: (parentId, levelKey) =>
            handleAddNode(levelKey as HierarchyLevelKey, parentId),
        } satisfies HierarchyEdgeData as unknown as Record<string, unknown>,
      };
    });

    return edges;
  }, [
    graph,
    visibleNodes,
    visibleEdges,
    fallbackPos,
    selectedNodeId,
    edgeMode,
    zoomPercent,
    rfNodesState,
    handleAddNode,
  ]);

  React.useEffect(() => {
    setRfNodesState((prev) => {
      const prevById = new Map(prev.map((n) => [n.id, n]));
      return derivedNodes.map((node) => {
        if (draggingNodeIdsRef.current.has(node.id)) {
          const existing = prevById.get(node.id);
          if (existing) {
            return { ...node, position: existing.position };
          }
        }
        return node;
      });
    });
  }, [derivedNodes]);

  React.useEffect(() => {
    if (!graph || didInitialFitRef.current || derivedNodes.length === 0) return;
    didInitialFitRef.current = true;
    const id = window.setTimeout(() => {
      void rf.fitView({ padding: 0.34, duration: 150 });
    }, 30);
    return () => window.clearTimeout(id);
  }, [graph, derivedNodes.length, rf]);

  const selectedNodeIds = React.useMemo(() => {
    const fromRf = rfNodesState.filter((n) => n.selected).map((n) => n.id);
    if (fromRf.length > 0) return fromRf;
    return selectedNodeId ? [selectedNodeId] : [];
  }, [rfNodesState, selectedNodeId]);

  const handleFitSelected = React.useCallback(() => {
    const targets = rfNodesState.filter((n) => selectedNodeIds.includes(n.id));
    if (targets.length > 0) {
      void rf.fitView({ nodes: targets, padding: 0.35, duration: 220 });
    }
  }, [rf, rfNodesState, selectedNodeIds]);

  const handlePaste = React.useCallback(() => {
    if (!clipboard || !graph || canvasLocked) return;
    const plan = buildPasteOps(clipboard, graph.nodes, graph.positions);
    for (const op of plan.ops) {
      store.enqueueOp(op as never);
    }
    const nextPos = { ...graph.positions, ...plan.newPositions };
    setGraph((g) => (g ? { ...g, positions: nextPos } : g));
    void saveCanvasLayout(graph.blueprintId, nextPos).catch(() => undefined);
    if (plan.createdIds[0]) setSelectedNodeId(plan.createdIds[0]);
    pushToast(`Pasted ${plan.createdIds.length} node(s)`, 'success');
  }, [canvasLocked, clipboard, graph, pushToast, store]);

  const handleAlignSelected = React.useCallback(
    (axis: 'horizontal' | 'vertical') => {
      if (!graph || selectedNodeIds.length < 2 || canvasLocked) return;
      const before: Record<string, { x: number; y: number }> = {};
      const after: Record<string, { x: number; y: number }> = {};
      const coords = selectedNodeIds.map((id) => {
        const p = rfNodesState.find((n) => n.id === id)?.position ?? graph.positions[id] ?? { x: 0, y: 0 };
        before[id] = { ...p };
        return p;
      });
      const avg =
        axis === 'horizontal'
          ? Math.round(coords.reduce((s, p) => s + p.y, 0) / coords.length)
          : Math.round(coords.reduce((s, p) => s + p.x, 0) / coords.length);
      const nextPos = { ...graph.positions };
      selectedNodeIds.forEach((id, idx) => {
        const cur = coords[idx]!;
        const pt = axis === 'horizontal' ? { x: cur.x, y: avg } : { x: avg, y: cur.y };
        after[id] = pt;
        nextPos[id] = pt;
      });
      layoutHistoryRef.current.recordMove(before, after);
      setRfNodesState((prev) =>
        prev.map((n) => (after[n.id] ? { ...n, position: after[n.id]! } : n)),
      );
      setGraph((g) => (g ? { ...g, positions: nextPos } : g));
      void saveCanvasLayout(graph.blueprintId, nextPos).catch(() => undefined);
    },
    [canvasLocked, graph, rfNodesState, selectedNodeIds],
  );

  useCanvasKeyboardShortcuts({
    enabled: Boolean(graph),
    locked: canvasLocked,
    onSpacePanChange: setSpacePanning,
    onAction: (action, e) => {
      if (action === 'escape') {
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (deleteConfirm) {
          setDeleteConfirm(null);
          return;
        }
        if (contextMenu) {
          setContextMenu(null);
          return;
        }
        if (searchOpen) {
          setSearchOpen(false);
          return;
        }
        if (renamingNodeId) {
          setRenamingNodeId(null);
          return;
        }
        if (draggingNodeIdsRef.current.size > 0) {
          const restore = preDragPositionsRef.current;
          draggingNodeIdsRef.current.clear();
          setRfNodesState((prev) =>
            prev.map((n) => (restore[n.id] ? { ...n, position: restore[n.id]! } : n)),
          );
          return;
        }
        setSelectedNodeId(null);
        setSelectedEdgeId(null);
        setRfNodesState((prev) => prev.map((n) => ({ ...n, selected: false })));
        return;
      }

      if (action === 'shortcutsHelp') {
        setShortcutsOpen((v) => !v);
        return;
      }
      if (action === 'search') {
        setSearchOpen((v) => !v);
        return;
      }
      if (action === 'zoomIn') {
        void rf.zoomIn({ duration: 150 });
        return;
      }
      if (action === 'zoomOut') {
        void rf.zoomOut({ duration: 150 });
        return;
      }
      if (action === 'fitView') {
        void rf.fitView({ padding: 0.28, duration: 200 });
        return;
      }
      if (action === 'zoom100') {
        void rf.zoomTo(1, { duration: 150 });
        return;
      }
      if (action === 'fitSelected') {
        handleFitSelected();
        return;
      }
      if (action === 'selectAll') {
        setRfNodesState((prev) => prev.map((n) => ({ ...n, selected: true })));
        return;
      }
      if (action === 'openConfig') {
        if (selectedNodeId) {
          setPanelCollapsed(false);
          setAiOpen(false);
        }
        return;
      }
      if (action === 'rename') {
        if (selectedNodeId && selectedNodeId !== 'inst') {
          setRenamingNodeId(selectedNodeId);
        }
        return;
      }
      if (action === 'copy' && graph) {
        const copied = copyNodesToClipboard(selectedNodeIds, graph.nodes, graph.positions);
        if (copied) {
          setClipboard(copied);
          pushToast(`Copied ${copied.nodes.length} node(s)`, 'info');
        }
        return;
      }
      if (action === 'cut' && graph) {
        const copied = copyNodesToClipboard(selectedNodeIds, graph.nodes, graph.positions);
        if (copied) {
          setClipboard(copied);
          requestDeleteNodes(selectedNodeIds);
        }
        return;
      }
      if (action === 'paste') {
        handlePaste();
        return;
      }
      if (action === 'duplicate') {
        for (const id of selectedNodeIds) {
          if (id !== 'inst') handleDuplicate(id);
        }
        return;
      }
      if (action === 'undo') {
        void handleUndo();
        return;
      }
      if (action === 'redo') {
        void handleRedo();
        return;
      }
      if (action === 'delete') {
        if (selectedEdgeId && graph) {
          const edge = graph.edges.find((ed) => ed.id === selectedEdgeId);
          if (edge && edge.target !== 'inst') {
            store.enqueueOp({ type: 'removeHierarchyNode', nodeId: edge.target });
            setSelectedEdgeId(null);
          }
          return;
        }
        requestDeleteNodes(selectedNodeIds);
        return;
      }

      if (!selectedNodeId || !graph) return;
      const step = e.shiftKey ? 40 : 16;
      const dx = action === 'nudgeLeft' ? -step : action === 'nudgeRight' ? step : 0;
      const dy = lockRows ? 0 : action === 'nudgeUp' ? -step : action === 'nudgeDown' ? step : 0;
      if (dx === 0 && dy === 0) return;

      const currentNode = rfNodesState.find((n) => n.id === selectedNodeId);
      if (!currentNode) return;
      const before = { [selectedNodeId]: { ...currentNode.position } };
      const nextPoint = {
        x: Math.round(currentNode.position.x + dx),
        y: Math.round(currentNode.position.y + dy),
      };
      layoutHistoryRef.current.recordMove(before, { [selectedNodeId]: nextPoint });
      const nextPos = { ...graph.positions, [selectedNodeId]: nextPoint };
      setRfNodesState((prev) =>
        prev.map((n) => (n.id === selectedNodeId ? { ...n, position: nextPoint } : n)),
      );
      setGraph((g) => (g ? { ...g, positions: nextPos } : g));
      void saveCanvasLayout(graph.blueprintId, nextPos).catch(() => undefined);
    },
  });

  const selectedNode = React.useMemo(
    () => graph?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph?.nodes, selectedNodeId],
  );

  const breadcrumb = React.useMemo(
    () => (graph ? buildNodeBreadcrumb(selectedNodeId, graph.nodes) : []),
    [graph, selectedNodeId],
  );

  const levelBands = React.useMemo(() => {
    if (!graph) return [];
    const posMap: Record<string, { x: number; y: number }> = { ...fallbackPos, ...graph.positions };
    for (const n of rfNodesState) {
      posMap[n.id] = n.position;
    }
    return computeLevelBands(visibleNodes, posMap, graph.levels);
  }, [graph, visibleNodes, fallbackPos, rfNodesState]);

  const searchMatches = React.useMemo(() => {
    if (!graph || !searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    return graph.nodes.filter(
      (n) => n.label.toLowerCase().includes(q) || n.level.toLowerCase().includes(q),
    );
  }, [graph, searchQuery]);

  const aiSuggestions = React.useMemo(() => {
    const list: string[] = [];
    if (store.state.sections.length === 0) {
      list.push('Add 2 sections (Sec A, Sec B)');
    }
    const unassignedFac = store.state.subjects.filter((s) => !s.assignedFacultyId).length;
    if (unassignedFac > 0) {
      list.push(`Assign qualified faculty to ${unassignedFac} unassigned subjects`);
    }
    const roomNodes = (store.state.hierarchyNodes ?? []).filter(
      (n) => n.level === 'section' || n.level === 'batch',
    );
    if (roomNodes.length > 0) {
      list.push(`Validate room capacity & conflicts for ${roomNodes[0]!.label}`);
    } else {
      list.push('Show available rooms for Section');
    }
    if (list.length === 0) {
      list.push('Summarize blueprint readiness and remaining warnings');
    }
    return list.slice(0, 3);
  }, [store.state.sections.length, store.state.subjects]);

  const mentionItems = React.useMemo(() => {
    const items: Array<{ id: string; label: string; kind: string }> = [];
    for (const n of graph?.nodes ?? []) {
      items.push({ id: n.id, label: n.label, kind: n.level });
    }
    for (const s of store.state.subjects) {
      items.push({ id: s.subjectId, label: `${s.code} ${s.name}`, kind: 'subject' });
    }
    for (const f of facultyList) {
      items.push({ id: f._id, label: f.name, kind: 'faculty' });
    }
    return items;
  }, [graph?.nodes, store.state.subjects, facultyList]);

  React.useEffect(() => {
    if (!aiOpen || !graph?.projectId) return;
    setAiContextNodeId(selectedNodeId);
    void fetchAiThreads(graph.projectId).then(setAiThreads).catch(() => undefined);
    void fetchAiBudget()
      .then((b) => setAiBudgetPercent(b.percent))
      .catch(() => undefined);
  }, [aiOpen, graph?.projectId, selectedNodeId]);

  const runAiStream = React.useCallback(
    async (promptText: string) => {
      if (!graph?.projectId) return;
      aiAbortRef.current?.abort();
      const ac = new AbortController();
      aiAbortRef.current = ac;
      aiRunIdRef.current = null;

      setAiLastPrompt(promptText);
      setAiError(null);
      setAiErrorCode(null);
      setAiBusy(true);
      setAiSteps([]);

      const userMsgId = `u_${Date.now()}`;
      const assistantMsgId = `a_${Date.now() + 1}`;
      setAiMessages((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', text: promptText },
        { id: assistantMsgId, role: 'assistant', text: '' },
      ]);

      const attachmentSummary = aiAttachment
        ? `File "${aiAttachment.filename}" (${aiAttachment.detectedKind}, ${aiAttachment.totalRows} rows): ${JSON.stringify(aiAttachment.rows.slice(0, 20))}`
        : undefined;

      try {
        await streamAiChat({
          projectId: graph.projectId,
          prompt: promptText,
          threadId: aiThreadId,
          selectedNodeId: aiContextNodeId ?? undefined,
          attachmentSummary,
          signal: ac.signal,
          onStarted: (evt) => {
            aiRunIdRef.current = evt.runId;
            setAiThreadId(evt.threadId);
          },
          onStep: (stepEvt) => {
            setAiSteps((prev) => {
              const idx = prev.findIndex((s) => s.step === stepEvt.step);
              if (idx >= 0) {
                const next = [...prev];
                next[idx] = stepEvt;
                return next;
              }
              return [...prev, stepEvt];
            });
          },
          onToken: (tok) => {
            setAiMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, text: `${m.text}${tok.text}` } : m,
              ),
            );
          },
          onProposal: (prop) => {
            store.setProposal({
              proposalId: prop.proposalId,
              summary: prop.summary,
              checks: [...(prop.checks ?? []), ...(prop.dryRunIssues ?? [])],
              ops: prop.ops ?? [],
            });
            setAiMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId && !m.text
                  ? { ...m, text: prop.summary }
                  : m,
              ),
            );
          },
          onError: (errEvt) => {
            setAiError(errEvt.message);
            setAiErrorCode(errEvt.code);
            setAiMessages((prev) =>
              prev.filter((m) => !(m.id === assistantMsgId && !m.text)),
            );
          },
          onDone: (doneEvt) => {
            if (doneEvt.budget) {
              setAiBudgetPercent(doneEvt.budget.percent);
            }
            if (graph.projectId) {
              void fetchAiThreads(graph.projectId).then(setAiThreads).catch(() => undefined);
            }
          },
        });
      } catch (err) {
        if (!ac.signal.aborted) {
          setAiError(err instanceof Error ? err.message : 'Slotly AI stream failed');
        }
      } finally {
        setAiBusy(false);
        aiRunIdRef.current = null;
      }
    },
    [graph?.projectId, aiAttachment, aiThreadId, aiContextNodeId, store],
  );

  if (loading) {
    return (
      <LoadingState message="Loading academic structure...">
        <CanvasSkeleton statusMessage="Loading academic structure..." />
      </LoadingState>
    );
  }

  if (loadError || !graph) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-[#09090b] text-xs text-red-400">
        <p>{loadError ?? 'Failed to load blueprint canvas.'}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded border border-white/15 px-3 py-1.5 text-zinc-200 hover:bg-white/10"
        >
          Retry
        </button>
      </div>
    );
  }

  const isEmpty = store.state.sections.length === 0 && (store.state.hierarchyNodes?.length ?? 0) === 0;

  return (
    <div ref={containerRef} className="flex h-screen flex-col bg-[#09090b]">
      <CanvasHeader
        projectId={graph.projectId}
        projectName={graph.projectName}
        projectStatus={graph.projectStatus}
        workflow={graph.workflow}
        syncStatus={store.syncStatus}
        pendingCount={store.pendingOps.length}
        blockingCount={graph.readiness.blocking}
        validating={validating}
        aiOpen={aiOpen}
        onToggleAi={() => setAiOpen((v) => !v)}
        onSelectStep={(stepKey) => {
          setPanelCollapsed(false);
          if (stepKey === 'academic' || stepKey === 'setup') {
            setInspectorTab('General');
          } else if (stepKey === 'review') {
            setInspectorTab('Checks');
          } else {
            const targetId =
              selectedNodeId === 'inst'
                ? graph.nodes.find((n) => n.level === 'department')?.id ?? selectedNodeId
                : selectedNodeId;
            if (targetId && targetId !== selectedNodeId) {
              setSelectedNodeId(targetId);
              setInspectorTab('Resources');
            } else {
              setInspectorTab(selectedNodeId === 'inst' ? 'General' : 'Resources');
            }
          }
        }}
        onRenameProject={(nextName) => {
          setGraph((g) => (g ? { ...g, projectName: nextName } : g));
          void apiFetch(`/projects/${graph.projectId}`, {
            method: 'PATCH',
            body: { name: nextName },
          })
            .then(() => pushToast('Project renamed', 'success'))
            .catch(() => pushToast('Unable to rename project', 'error'));
        }}
        onDuplicateProject={() => {
          void apiFetch<{ project?: { _id: string } }>(`/projects/${graph.projectId}/duplicate`, {
            method: 'POST',
          })
            .then((res) => {
              pushToast('Project duplicated', 'success');
              if (res.project?._id) {
                router.push(routes.project(res.project._id).canvas());
              }
            })
            .catch(() => pushToast('Unable to duplicate project', 'error'));
        }}
        onRetrySync={() => void store.flushPending()}
        onSaveTemplate={() => {
          void saveCanvasAsTemplate({
            name: `${graph.projectName} Template`,
            projectId: graph.projectId,
            includeConstraints: true,
          }).then(() => pushToast('Saved blueprint as template', 'success'));
        }}
        onValidate={() => {
          setValidating(true);
          void validateCanvasBlueprint(graph.blueprintId)
            .then(() => {
              pushToast('Validation complete', 'success');
              router.push(routes.project(graph.projectId).validate());
            })
            .finally(() => setValidating(false));
        }}
      />

      <div className="flex min-h-0 flex-1">
        <div
          className="relative flex-1 bg-[#070709]"
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('application/slotly-level')) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }
          }}
          onDrop={(e) => {
            const level = e.dataTransfer.getData('application/slotly-level') as HierarchyLevelKey;
            setDraggingLevel(null);
            if (!level) return;
            e.preventDefault();
            const flowPoint = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
            const { parent, reason } = resolveDropParent(
              flowPoint,
              graph.nodes,
              graph.positions,
              level,
              graph.levels,
              selectedNodeId,
            );
            if (!parent) {
              pushToast(reason ?? `${level} cannot be placed here`, 'warning');
              return;
            }
            handleAddNode(level, parent.id);
          }}
        >
          <ReactFlow
            nodes={rfNodesState}
            edges={rfEdges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            onNodesChange={(changes: NodeChange[]) => {
              setRfNodesState((prev) => applyNodeChanges(changes, prev));
            }}
            panOnDrag={toolMode === 'pan' || spacePanning || [1]}
            selectionOnDrag={toolMode === 'select' && !spacePanning}
            nodesDraggable={!canvasLocked}
            snapToGrid={snapToGrid}
            snapGrid={[16, 16]}
            multiSelectionKeyCode={['Control', 'Meta', 'Shift']}
            minZoom={0.35}
            maxZoom={1.75}
            onMoveEnd={(_e, vp) => setZoomPercent(Math.round(vp.zoom * 100))}
            onNodeClick={(_e, node) => {
              setSelectedNodeId(node.id);
              setSelectedEdgeId(null);
              setContextMenu(null);
              store.selectNode(node.id);
              setPanelCollapsed(false);
              setAiOpen(false);
            }}
            onEdgeClick={(_e, edge) => {
              setSelectedEdgeId(edge.id);
              setContextMenu(null);
            }}
            onPaneClick={() => {
              setContextMenu(null);
              setSelectedEdgeId(null);
            }}
            onNodeContextMenu={(e, node) => {
              e.preventDefault();
              setSelectedNodeId(node.id);
              setContextMenu({
                kind: 'node',
                nodeId: node.id,
                x: e.clientX,
                y: e.clientY,
                isRoot: node.id === 'inst',
                label: (node.data as { label?: string }).label ?? node.id,
              });
            }}
            onEdgeContextMenu={(e, edge) => {
              e.preventDefault();
              setSelectedEdgeId(edge.id);
              setContextMenu({
                kind: 'edge',
                edgeId: edge.id,
                x: e.clientX,
                y: e.clientY,
                source: edge.source,
                target: edge.target,
              });
            }}
            onPaneContextMenu={(e) => {
              e.preventDefault();
              setContextMenu({ kind: 'canvas', x: e.clientX, y: e.clientY });
            }}
            onNodeDragStart={(_e, node, draggedNodes) => {
              const active = draggedNodes && draggedNodes.length > 0 ? draggedNodes : [node];
              draggingNodeIdsRef.current = new Set(active.map((n) => n.id));
              const saved: Record<string, { x: number; y: number }> = {};
              for (const n of active) {
                saved[n.id] = { x: n.position.x, y: n.position.y };
              }
              preDragPositionsRef.current = saved;
            }}
            onNodeDrag={(_e, node, draggedNodes) => {
              if (!lockRows) return;
              const active = draggedNodes && draggedNodes.length > 0 ? draggedNodes : [node];
              const activeIds = new Set(active.map((n) => n.id));
              setRfNodesState((prev) =>
                prev.map((n) => {
                  if (!activeIds.has(n.id)) return n;
                  const lockedY = preDragPositionsRef.current[n.id]?.y;
                  if (lockedY === undefined || n.position.y === lockedY) return n;
                  return { ...n, position: { x: n.position.x, y: lockedY } };
                }),
              );
            }}
            onNodeDragStop={(_e, node, draggedNodes) => {
              if (!graph) return;
              const active = draggedNodes && draggedNodes.length > 0 ? draggedNodes : [node];
              draggingNodeIdsRef.current.clear();
              const nextPos = { ...graph.positions };
              const after: Record<string, { x: number; y: number }> = {};
              for (const n of active) {
                const lockedY = lockRows ? preDragPositionsRef.current[n.id]?.y : undefined;
                const pt = {
                  x: Math.round(n.position.x),
                  y: Math.round(lockedY ?? n.position.y),
                };
                nextPos[n.id] = pt;
                after[n.id] = pt;
              }
              layoutHistoryRef.current.recordMove(preDragPositionsRef.current, after);
              setGraph((g) => (g ? { ...g, positions: nextPos } : g));
              void saveCanvasLayout(graph.blueprintId, nextPos).catch(() => undefined);
            }}
            onConnect={() => {
              pushToast(
                'Hierarchy connections are rule-driven. Drag a level from the left panel onto a valid parent.',
                'warning',
              );
            }}
            onDoubleClick={(e) => {
              if ((e.target as HTMLElement).classList.contains('react-flow__pane')) {
                void rf.fitView({ padding: 0.25, duration: 200 });
              }
            }}
          >
            <LevelBandsLayer
              bands={levelBands}
              hoveredLevel={hoveredLevel}
              selectedLevel={selectedNode?.level ?? null}
            />
            <Background
              variant={BackgroundVariant.Dots}
              gap={22}
              size={1}
              color="rgba(255, 255, 255, 0.14)"
            />
          </ReactFlow>

          <div className="pointer-events-auto absolute left-4 top-4 z-20">
            <CanvasErrorBoundary areaName="Hierarchy Levels">
              <LevelRail
                levels={graph.levels}
                nodes={graph.nodes}
                highlighted={isEmpty}
                selectedLevel={selectedNode?.level ?? null}
                hoveredLevel={hoveredLevel}
                breadcrumb={breadcrumb}
                onHoverLevel={setHoveredLevel}
                onFocusLevel={(lvl) => {
                  const targets = rfNodesState.filter((n) => (n.data as { level?: string }).level === lvl);
                  if (targets.length > 0) {
                    void rf.fitView({ nodes: targets, padding: 0.4, duration: 250 });
                  }
                }}
                onSelectAllLevel={(lvl) => {
                  const targets = graph.nodes.filter((n) => n.level === lvl);
                  if (targets.length > 0) {
                    const ids = new Set(targets.map((t) => t.id));
                    setRfNodesState((prev) => prev.map((n) => ({ ...n, selected: ids.has(n.id) })));
                    setSelectedNodeId(targets[0]!.id);
                  }
                }}
                onFitLevels={() => void handleAutoLayout()}
                onDragLevelStart={(lvl) => setDraggingLevel(lvl)}
                onDragLevelEnd={() => setDraggingLevel(null)}
                onQuickAdd={(lvl) => {
                  const selectedParent = graph.nodes.find((n) => n.id === selectedNodeId);
                  const targetParent =
                    selectedParent && canDropUnderParent(lvl, selectedParent.level, graph.levels)
                      ? selectedParent
                      : getFirstValidParent(graph.nodes, lvl, graph.levels);
                  if (!targetParent) {
                    pushToast(`Add a valid parent level before adding ${lvl}`, 'warning');
                    return;
                  }
                  handleAddNode(lvl, targetParent.id);
                }}
              />
            </CanvasErrorBoundary>
          </div>

          <div className="pointer-events-auto absolute right-4 top-4 z-20">
            <ReadinessCard
              percent={graph.readiness.percent}
              blocking={graph.readiness.blocking}
              warnings={graph.readiness.warnings}
              onOpenChecks={() => {
                setPanelCollapsed(false);
                setInspectorTab('Checks');
              }}
            />
          </div>

          <MultiSelectToolbar
            selectedCount={selectedNodeIds.length}
            locked={canvasLocked}
            onDuplicate={() => {
              for (const id of selectedNodeIds) {
                if (id !== 'inst') handleDuplicate(id);
              }
            }}
            onDelete={() => requestDeleteNodes(selectedNodeIds)}
            onAlignHorizontal={() => handleAlignSelected('horizontal')}
            onAlignVertical={() => handleAlignSelected('vertical')}
            onFitSelected={handleFitSelected}
          />

          <div className="absolute bottom-4 left-1/2 -translate-x-1/2">
            <BottomToolbar
              mode={toolMode}
              lockRows={lockRows}
              edgeMode={edgeMode}
              zoomPercent={zoomPercent}
              snapToGrid={snapToGrid}
              canvasLocked={canvasLocked}
              onModeChange={setToolMode}
              onToggleLockRows={() => setLockRows((v) => !v)}
              onToggleGrid={() => setSnapToGrid((v) => !v)}
              onToggleCanvasLock={() => setCanvasLocked((v) => !v)}
              onOpenShortcuts={() => setShortcutsOpen(true)}
              onEdgeModeChange={handleEdgeModeChange}
              onUndo={() => void handleUndo()}
              onRedo={() => void handleRedo()}
              onSearchOpen={() => setSearchOpen((s) => !s)}
              onZoomOut={() => void rf.zoomOut({ duration: 150 })}
              onZoomIn={() => void rf.zoomIn({ duration: 150 })}
              onFitView={() => void rf.fitView({ padding: 0.25, duration: 200 })}
              onFitSelected={handleFitSelected}
              onAutoLayout={() => void handleAutoLayout()}
              onFullscreen={() => {
                if (!document.fullscreenElement) {
                  void containerRef.current?.requestFullscreen();
                } else {
                  void document.exitFullscreen();
                }
              }}
            />
          </div>

          <CanvasContextMenu
            target={contextMenu}
            locked={canvasLocked}
            canPaste={Boolean(clipboard)}
            onClose={() => setContextMenu(null)}
            onConfigureNode={(id) => {
              setSelectedNodeId(id);
              setPanelCollapsed(false);
              setAiOpen(false);
            }}
            onRenameNode={(id) => setRenamingNodeId(id)}
            onDuplicateNode={handleDuplicate}
            onCopyNode={(id) => {
              const copied = copyNodesToClipboard([id], graph.nodes, graph.positions);
              if (copied) {
                setClipboard(copied);
                pushToast('Copied node', 'info');
              }
            }}
            onDeleteNode={handleDelete}
            onSelectConnected={(id) => {
              const connected = new Set<string>([id]);
              for (const e of graph.edges) {
                if (e.source === id) connected.add(e.target);
                if (e.target === id) connected.add(e.source);
              }
              setRfNodesState((prev) =>
                prev.map((n) => ({ ...n, selected: connected.has(n.id) })),
              );
            }}
            onFitNode={(id) => {
              const target = rfNodesState.find((n) => n.id === id);
              if (target) void rf.fitView({ nodes: [target], padding: 0.4, duration: 220 });
            }}
            onAddChildNode={(id) => {
              const node = graph.nodes.find((n) => n.id === id);
              if (node) handleAddChild(id, node.level);
            }}
            onInspectEdge={(source) => {
              setSelectedNodeId(source);
              setPanelCollapsed(false);
            }}
            onDeleteEdge={(targetNodeId) => handleDelete(targetNodeId)}
            onPaste={handlePaste}
            onSelectAll={() =>
              setRfNodesState((prev) => prev.map((n) => ({ ...n, selected: true })))
            }
            onFitView={() => void rf.fitView({ padding: 0.28, duration: 200 })}
            onResetZoom={() => void rf.zoomTo(1, { duration: 150 })}
            onAddSection={() => handleAddNode('section', 'inst')}
          />

          <DeleteConfirmDialog
            open={Boolean(deleteConfirm)}
            targetLabels={deleteConfirm?.labels ?? []}
            dependentChildCount={deleteConfirm?.dependentCount ?? 0}
            onCancel={() => setDeleteConfirm(null)}
            onConfirm={() => {
              if (deleteConfirm) executeDeleteIds(deleteConfirm.ids);
            }}
          />

          <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

          {isEmpty ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <CanvasEmptyState onAddFirstSection={() => handleAddNode('section', 'inst')} />
            </div>
          ) : null}

          {searchOpen ? (
            <div className="absolute left-1/2 top-4 z-30 w-72 -translate-x-1/2 rounded-xl border border-white/15 bg-zinc-950 p-2.5 shadow-2xl">
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search nodes by name or level..."
                className="w-full rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-white/40 focus:outline-none"
              />
              {searchMatches.length > 0 ? (
                <div className="mt-2 max-h-44 space-y-1 overflow-y-auto">
                  {searchMatches.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSelectedNodeId(m.id);
                        setSearchOpen(false);
                        setPanelCollapsed(false);
                        setAiOpen(false);
                        const pos = graph.positions[m.id];
                        if (pos) void rf.setCenter(pos.x + 110, pos.y + 40, { zoom: 1, duration: 250 });
                      }}
                      className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs text-zinc-200 hover:bg-white/10"
                    >
                      <span className="truncate">{m.label}</span>
                      <span className="font-mono text-[10px] uppercase text-zinc-500">
                        {m.level}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <CanvasErrorBoundary areaName="Node Inspector">
          <RightInspector
            projectId={graph.projectId}
            collapsed={panelCollapsed}
            activeTab={inspectorTab}
            selectedNode={selectedNode}
            allNodes={graph.nodes}
            state={store.state}
            issueCount={graph.readiness.blocking + graph.readiness.warnings}
            facultyList={facultyList}
            subjectList={subjectList}
            roomList={roomList}
            autoAssignBusy={autoAssignBusy}
            onToggleCollapse={() => {
              setPanelCollapsed((c) => !c);
              setTimeout(() => void rf.fitView({ padding: 0.2, duration: 200 }), 120);
            }}
            onSelectTab={setInspectorTab}
            onEnqueueOp={(op) => store.enqueueOp(op)}
            onUndo={() => void handleUndo()}
            onAutoAssign={() => {
              setAutoAssignBusy(true);
              void apiFetch<{ rev?: number }>(`/blueprints/${graph.blueprintId}/auto-assign`, {
                method: 'POST',
                body: {},
              })
                .then(async () => {
                  const [bp] = await Promise.all([
                    apiFetch<{ rev: number; state: BlueprintDocumentState }>(
                      `/blueprints/${graph.blueprintId}`,
                    ),
                    reloadGraph(graph.blueprintId),
                  ]);
                  useBlueprintStore.getState().init(graph.blueprintId, bp.state, bp.rev);
                  pushToast('Auto-assigned qualified faculty', 'success');
                })
                .catch((err) => {
                  pushToast(err instanceof Error ? err.message : 'Auto-assign failed', 'error');
                })
                .finally(() => setAutoAssignBusy(false));
            }}
          />
        </CanvasErrorBoundary>

        <CanvasErrorBoundary areaName="Slotly AI">
          <AiAssistantDrawer
            open={aiOpen}
            projectId={graph.projectId}
            aiAvailable={aiAvailable}
            aiInput={aiInput}
            aiBusy={aiBusy}
            aiError={aiError}
            aiErrorCode={aiErrorCode}
            proposal={store.proposal}
            messages={aiMessages}
            steps={aiSteps}
            suggestions={aiSuggestions}
            selectedNodeLabel={
              aiContextNodeId
                ? graph.nodes.find((n) => n.id === aiContextNodeId)?.label ?? null
                : null
            }
            mentionItems={mentionItems}
            threads={aiThreads}
            budgetPercent={aiBudgetPercent}
            attachment={aiAttachment}
            onClose={() => setAiOpen(false)}
            onNewChat={() => {
              setAiThreadId(undefined);
              setAiMessages([]);
              setAiSteps([]);
              setAiError(null);
              store.setProposal(null);
            }}
            onSelectThread={(tid) => {
              setAiThreadId(tid);
              setAiError(null);
              void fetchThreadMessages(tid)
                .then((msgs) =>
                  setAiMessages(
                    msgs.map((m) => ({
                      id: m._id,
                      role: m.role,
                      text: m.content,
                      facts: m.facts,
                    })),
                  ),
                )
                .catch(() => undefined);
            }}
            onDeleteThread={(tid) => {
              void deleteAiThread(tid)
                .then(() => {
                  setAiThreads((prev) => prev.filter((t) => t._id !== tid));
                  if (aiThreadId === tid) {
                    setAiThreadId(undefined);
                    setAiMessages([]);
                  }
                })
                .catch(() => undefined);
            }}
            onClearContextNode={() => setAiContextNodeId(null)}
            onAiInputChange={setAiInput}
            onAiPrompt={(override) => {
              const prompt = (override ?? aiInput).trim();
              if (!prompt) return;
              void runAiStream(prompt);
            }}
            onStopStreaming={() => {
              aiAbortRef.current?.abort();
              if (aiRunIdRef.current) {
                void cancelAiRun(aiRunIdRef.current).catch(() => undefined);
              }
              setAiBusy(false);
            }}
            onRetry={() => {
              if (aiLastPrompt) void runAiStream(aiLastPrompt);
            }}
            onFeedback={(messageId, rating) => {
              setAiMessages((prev) =>
                prev.map((m) => (m.id === messageId ? { ...m, feedback: rating } : m)),
              );
              if (aiThreadId) {
                void submitAiFeedback(aiThreadId, messageId, rating).catch(() => undefined);
              }
            }}
            onFileUpload={(file) => {
              void file
                .text()
                .then((content) => parseAiAttachment(file.name, content))
                .then((parsed) => {
                  setAiAttachment(parsed);
                  pushToast(`Extracted ${parsed.totalRows} rows from ${parsed.filename}`, 'success');
                })
                .catch((err) => {
                  setAiError(err instanceof Error ? err.message : 'File could not be parsed');
                });
            }}
            onClearAttachment={() => setAiAttachment(null)}
            onAiAccept={() => {
              const prop = store.proposal;
              if (!prop) return;
              setAiBusy(true);
              void apiFetch(`/ai/proposals/${prop.proposalId}/accept`, { method: 'POST' })
                .then(async () => {
                  store.setProposal(null);
                  const [bp] = await Promise.all([
                    apiFetch<{ rev: number; state: BlueprintDocumentState }>(
                      `/blueprints/${graph.blueprintId}`,
                    ),
                    reloadGraph(graph.blueprintId),
                  ]);
                  useBlueprintStore.getState().init(graph.blueprintId, bp.state, bp.rev);
                  pushToast('AI proposal applied', 'success');
                })
                .catch((err) => {
                  setAiError(err instanceof Error ? err.message : 'Unable to apply proposal');
                })
                .finally(() => setAiBusy(false));
            }}
            onAiReject={() => {
              const prop = store.proposal;
              if (!prop) return;
              void apiFetch(`/ai/proposals/${prop.proposalId}/reject`, { method: 'POST' })
                .catch(() => undefined)
                .finally(() => store.setProposal(null));
            }}
          />
        </CanvasErrorBoundary>
      </div>
    </div>
  );
}

export function CanvasWorkspace() {
  return (
    <ReactFlowProvider>
      <CanvasWorkspaceInner />
    </ReactFlowProvider>
  );
}
