# Canvas Node Dragging Diagnosis

## Symptom
Dragging a node on the Blueprint Canvas does not follow the cursor smoothly (nodes stay put, snap late, or reset on state updates).

## Root Causes Identified

1. **Missing `onNodesChange` handler on `<ReactFlow>`** (`apps/web/src/features/canvas/components/CanvasWorkspace.tsx`):
   - `<ReactFlow nodes={rfNodes} ... />` passes a controlled `nodes` array without an `onNodesChange` handler.
   - `@xyflow/react` emits `position` changes on every pointer move during drag; without `onNodesChange` applying `applyNodeChanges(changes, prevNodes)`, the controlled `nodes` prop never updates per frame, so nodes do not follow the cursor.

2. **Node array and `data` closures rebuilt on every render** (`CanvasWorkspace.tsx`):
   - `rfNodes` is rebuilt inside `useMemo` whenever `graph`, `collapsedIds`, `selectedNodeId`, or inline callbacks (`handleAddChild`, `handleDuplicate`, `handleDelete`) change.
   - Interactive elements inside `HierarchyNodeCard.tsx` (`<button>`, `<input>`) lacked the `nodrag` / `nopan` classes, causing pointer events on child controls to conflict with node dragging.

3. **Palette drop ignores pointer coordinates** (`CanvasWorkspace.tsx`):
   - `onDrop` always used `selectedNodeId ?? 'inst'` instead of converting screen coordinates (`clientX`, `clientY`) via `screenToFlowPosition` and resolving the target parent node under the cursor.

4. **Unconditional `fitView` and socket/revision reloads overwrite positions**:
   - `<ReactFlow fitView>` re-runs fit-view on graph updates, and `store.rev !== graph.rev` triggers `reloadGraph()`, overwriting local drag positions when an echo or validation update arrives.

5. **Missing drag ergonomics**:
   - No active-drag tracking (`draggingNodeIdsRef`) to guard against incoming layout updates mid-drag.
   - No `"Lock to level rows"` constraint mode, no `Escape` key drag cancellation, and no arrow-key nudging.

## Resolution
- Maintain controlled `nodes` state updated per frame via `applyNodeChanges` in `onNodesChange`.
- Track `draggingNodeIdsRef` and `preDragPositionsRef` on `onNodeDragStart` / `onNodeDrag` / `onNodeDragStop`.
- Persist layout to `saveCanvasLayout` **only** on `onNodeDragStop` (and after arrow-key nudge).
- Ignore incoming `graph.positions` updates for any node currently in `draggingNodeIdsRef`.
- Run `fitView` only once on initial graph load (with padding clearing floating toolbars), not on every revision change.
- Add `nodrag` to all interactive buttons/inputs inside `HierarchyNodeCard`, use neutral selection styling, and support `screenToFlowPosition` hit-testing on palette drops.
