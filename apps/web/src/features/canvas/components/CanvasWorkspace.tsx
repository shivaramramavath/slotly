'use client';

import * as React from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  MiniMap,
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
import { apiFetch } from '@/lib/api-client';
import { LoadingState } from '@/shared/data-states/LoadingState';
import { CanvasSkeleton } from '@/shared/ui/skeletons';
import type { ResourceRowDto } from '@/features/resources/api/resources.api';
import { useBlueprintStore, type AiProposalState } from '@/stores/blueprint-store';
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
import { BottomToolbar } from './BottomToolbar';
import { CanvasHeader } from './CanvasHeader';
import { CanvasEmptyState, LegendPill, ReadinessCard } from './CanvasOverlays';
import { HierarchyEdge } from './HierarchyEdge';
import { HierarchyNodeCard, type HierarchyNodeData } from './HierarchyNodeCard';
import { LevelRail } from './LevelRail';
import { RightInspector, type InspectorTab } from './RightInspector';

const NODE_TYPES = { hierarchyNode: HierarchyNodeCard };
const EDGE_TYPES = { hierarchyEdge: HierarchyEdge };

function CanvasWorkspaceInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { pushToast } = useToast();
  const rf = useReactFlow();
  const store = useBlueprintStore();

  const [graph, setGraph] = React.useState<CanvasGraphResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = React.useState<string | null>('inst');
  const [collapsedIds, setCollapsedIds] = React.useState<Set<string>>(() => new Set());
  const [panelCollapsed, setPanelCollapsed] = React.useState(false);
  const [inspectorTab, setInspectorTab] = React.useState<InspectorTab>('Resources');
  const [toolMode, setToolMode] = React.useState<'select' | 'pan'>('select');
  const [lockRows, setLockRows] = React.useState(false);
  const [edgeMode, setEdgeMode] = React.useState<EdgeStyleMode>('curved');
  const [draggingLevel, setDraggingLevel] = React.useState<HierarchyLevelKey | null>(null);
  const [zoomPercent, setZoomPercent] = React.useState(100);
  const [rfNodesState, setRfNodesState] = React.useState<Node[]>([]);
  const draggingNodeIdsRef = React.useRef<Set<string>>(new Set());
  const preDragPositionsRef = React.useRef<Record<string, { x: number; y: number }>>({});
  const didInitialFitRef = React.useRef(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');

  const [aiAvailable, setAiAvailable] = React.useState(true);
  const [aiInput, setAiInput] = React.useState('');
  const [aiBusy, setAiBusy] = React.useState(false);
  const [aiError, setAiError] = React.useState<string | null>(null);
  const [autoAssignBusy, setAutoAssignBusy] = React.useState(false);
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
      if (nodeId === 'inst') return;
      store.enqueueOp({ type: 'removeHierarchyNode', nodeId });
      if (selectedNodeId === nodeId) setSelectedNodeId('inst');
    },
    [selectedNodeId, store],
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
    if (!store.blueprintId) return;
    const res = await apiFetch<{ rev: number; state: BlueprintDocumentState }>(
      `/blueprints/${store.blueprintId}/undo`,
      { method: 'POST' },
    );
    useBlueprintStore.getState().init(store.blueprintId, res.state, res.rev);
  }, [store.blueprintId]);

  const handleRedo = React.useCallback(async () => {
    if (!store.blueprintId) return;
    const res = await apiFetch<{ rev: number; state: BlueprintDocumentState }>(
      `/blueprints/${store.blueprintId}/redo`,
      { method: 'POST' },
    );
    useBlueprintStore.getState().init(store.blueprintId, res.state, res.rev);
  }, [store.blueprintId]);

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
    const nodes: Node[] = visibleNodes.map((n) => ({
      id: n.id,
      type: 'hierarchyNode',
      position: graph.positions[n.id] ?? fallbackPos[n.id] ?? { x: 80, y: 40 },
      selected: selectedNodeId === n.id,
      data: {
        ...n,
        collapsed: collapsedIds.has(n.id),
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
    }));

    if (store.proposal && store.previewEnabled) {
      store.proposal.ops.forEach((op, idx) => {
        if (op.type === 'addSection') {
          nodes.push({
            id: `ghost_${op.sectionId}`,
            type: 'hierarchyNode',
            position: { x: 100 + idx * 240, y: 420 },
            data: {
              id: `ghost_${op.sectionId}`,
              level: 'section',
              label: op.name,
              summary: `${op.strength} students · AI proposal`,
              status: 'attention',
              progress: 50,
              blockingCount: 0,
              warningCount: 0,
              childCount: 0,
              optional: false,
              ghost: true,
            } satisfies HierarchyNodeData as unknown as Record<string, unknown>,
          });
        }
      });
    }

    return nodes;
  }, [
    graph,
    visibleNodes,
    fallbackPos,
    collapsedIds,
    selectedNodeId,
    draggingLevel,
    store.proposal,
    store.previewEnabled,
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

    if (store.proposal && store.previewEnabled) {
      const anchorId = selectedNodeId ?? 'inst';
      const anchorNode = nodeById.get(anchorId);
      store.proposal.ops.forEach((op) => {
        if (op.type === 'addSection') {
          edges.push({
            id: `ghost_edge_${op.sectionId}`,
            source: anchorId,
            target: `ghost_${op.sectionId}`,
            type: 'hierarchyEdge',
            data: {
              isGhost: true,
              optional: false,
              parentLabel: anchorNode?.label ?? 'Institution',
              childLabel: op.name,
              relationshipText: 'AI proposal preview',
              edgeMode,
            } satisfies HierarchyEdgeData as unknown as Record<string, unknown>,
          });
        }
      });
    }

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
    store.proposal,
    store.previewEnabled,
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
      void rf.fitView({ padding: 0.28, duration: 150 });
    }, 30);
    return () => window.clearTimeout(id);
  }, [graph, derivedNodes.length, rf]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'Escape' && draggingNodeIdsRef.current.size > 0) {
        const restore = preDragPositionsRef.current;
        draggingNodeIdsRef.current.clear();
        setRfNodesState((prev) =>
          prev.map((n) => (restore[n.id] ? { ...n, position: restore[n.id]! } : n)),
        );
        return;
      }

      if (!selectedNodeId || !graph) return;
      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      const step = e.shiftKey ? 40 : 16;
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = lockRows ? 0 : e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      if (dx === 0 && dy === 0) return;

      const currentNode = rfNodesState.find((n) => n.id === selectedNodeId);
      if (!currentNode) return;
      const nextPoint = {
        x: Math.round(currentNode.position.x + dx),
        y: Math.round(currentNode.position.y + dy),
      };
      const nextPos = { ...graph.positions, [selectedNodeId]: nextPoint };
      setRfNodesState((prev) =>
        prev.map((n) => (n.id === selectedNodeId ? { ...n, position: nextPoint } : n)),
      );
      setGraph((g) => (g ? { ...g, positions: nextPos } : g));
      void saveCanvasLayout(graph.blueprintId, nextPos).catch(() => undefined);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedNodeId, graph, lockRows, rfNodesState]);

  const selectedNode = React.useMemo(
    () => graph?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph?.nodes, selectedNodeId],
  );

  const searchMatches = React.useMemo(() => {
    if (!graph || !searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    return graph.nodes.filter(
      (n) => n.label.toLowerCase().includes(q) || n.level.toLowerCase().includes(q),
    );
  }, [graph, searchQuery]);

  if (loading) {
    return (
      <LoadingState message="Loading blueprint canvas...">
        <CanvasSkeleton />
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
        onSaveTemplate={() => {
          void saveCanvasAsTemplate({
            name: `${graph.projectName} Template`,
            projectId: graph.projectId,
            includeConstraints: true,
          }).then(() => pushToast('Saved blueprint as template', 'success'));
        }}
        onValidate={() => {
          void validateCanvasBlueprint(graph.blueprintId).then(() => {
            pushToast('Validation complete', 'success');
            router.push(routes.project(graph.projectId).validate());
          });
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
            panOnDrag={toolMode === 'pan'}
            selectionOnDrag={toolMode === 'select'}
            minZoom={0.35}
            maxZoom={1.75}
            onMoveEnd={(_e, vp) => setZoomPercent(Math.round(vp.zoom * 100))}
            onNodeClick={(_e, node) => {
              setSelectedNodeId(node.id);
              store.selectNode(node.id);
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
              for (const n of active) {
                const lockedY = lockRows ? preDragPositionsRef.current[n.id]?.y : undefined;
                nextPos[n.id] = {
                  x: Math.round(n.position.x),
                  y: Math.round(lockedY ?? n.position.y),
                };
              }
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
            <Background
              variant={BackgroundVariant.Dots}
              gap={22}
              size={1}
              color="rgba(255, 255, 255, 0.14)"
            />
            <MiniMap
              pannable
              zoomable
              nodeColor="#27272a"
              maskColor="rgba(9, 9, 11, 0.78)"
              style={{
                backgroundColor: '#111114',
                border: '1px solid rgba(255,255,255,0.14)',
                borderRadius: 10,
              }}
            />
          </ReactFlow>

          <div className="pointer-events-auto absolute left-4 top-4 z-20">
            <LevelRail
              levels={graph.levels}
              nodes={graph.nodes}
              highlighted={isEmpty}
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
          </div>

          <div className="pointer-events-auto absolute right-4 top-4 z-20">
            <ReadinessCard
              percent={graph.readiness.percent}
              blocking={graph.readiness.blocking}
              warnings={graph.readiness.warnings}
              onClick={() => {
                setPanelCollapsed(false);
                setInspectorTab('Checks');
              }}
            />
          </div>

          <div className="pointer-events-none absolute bottom-4 left-4">
            <LegendPill />
          </div>

          <div className="absolute bottom-4 left-1/2 -translate-x-1/2">
            <BottomToolbar
              mode={toolMode}
              lockRows={lockRows}
              edgeMode={edgeMode}
              zoomPercent={zoomPercent}
              onModeChange={setToolMode}
              onToggleLockRows={() => setLockRows((v) => !v)}
              onEdgeModeChange={handleEdgeModeChange}
              onUndo={() => void handleUndo()}
              onRedo={() => void handleRedo()}
              onSearchOpen={() => setSearchOpen((s) => !s)}
              onZoomOut={() => void rf.zoomOut({ duration: 150 })}
              onZoomIn={() => void rf.zoomIn({ duration: 150 })}
              onFitView={() => void rf.fitView({ padding: 0.2, duration: 200 })}
              onAutoLayout={() => void handleAutoLayout()}
              onFullscreen={() => {
                if (!document.fullscreenElement) {
                  void containerRef.current?.requestFullscreen();
                } else {
                  void document.exitFullscreen();
                }
              }}
              onResetLayout={() => void handleAutoLayout()}
            />
          </div>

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

        <RightInspector
          projectId={graph.projectId}
          collapsed={panelCollapsed}
          activeTab={inspectorTab}
          selectedNode={selectedNode}
          state={store.state}
          issueCount={(selectedNode?.blockingCount ?? 0) + (selectedNode?.warningCount ?? 0)}
          proposal={store.proposal}
          aiAvailable={aiAvailable}
          aiInput={aiInput}
          aiBusy={aiBusy}
          aiError={aiError}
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
          onAiInputChange={setAiInput}
          onAiPrompt={() => {
            if (!aiInput.trim()) return;
            setAiError(null);
            setAiBusy(true);
            void apiFetch<AiProposalState & { dryRunIssues?: string[] }>(
              `/ai/projects/${graph.projectId}/propose`,
              {
                method: 'POST',
                body: {
                  prompt: aiInput.trim(),
                  selectedNodeId: selectedNodeId ?? undefined,
                },
              },
            )
              .then((res) => {
                store.setProposal({
                  proposalId: res.proposalId,
                  summary: res.summary,
                  checks: [...(res.checks ?? []), ...(res.dryRunIssues ?? [])],
                  ops: res.ops ?? [],
                });
                store.setPreviewEnabled(true);
              })
              .catch((err) => {
                setAiError(err instanceof Error ? err.message : 'Slotly AI request failed');
              })
              .finally(() => setAiBusy(false));
          }}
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
