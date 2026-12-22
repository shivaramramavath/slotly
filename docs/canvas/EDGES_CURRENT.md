# Blueprint Canvas Edges — Current State

## Edge Derivation (`apps/api/src/modules/blueprint/application/blueprint-graph.service.ts`)
- Edges are derived dynamically from `nodes` (`parentId -> id`) with `{ id, source, target, optional }`.
- `optional` is determined by `n.optional` (from `HierarchyLevelConfig`).
- No edge geometry is stored in MongoDB; positions are stored per node.

## Current Edge Component (`apps/web/src/features/canvas/components/HierarchyEdge.tsx`)
- Uses `@xyflow/react`'s `getSmoothStepPath({ borderRadius: 10 })` + `<BaseEdge />`.
- **Styles**:
  - `strokeWidth`: `1.5`
  - `stroke`: `rgba(255,255,255,0.22)` if `data.optional`, else `rgba(255,255,255,0.38)`
  - `strokeDasharray`: `'5 4'` if `data.optional`, else `undefined`

## Current Handles (`apps/web/src/features/canvas/components/HierarchyNodeCard.tsx`)
- `<Handle type="target" position={Position.Top} className="!h-2 !w-2 !border-0 !bg-zinc-600" />`
- `<Handle type="source" position={Position.Bottom} className="!h-2 !w-2 !border-0 !bg-zinc-600" />`

## Problems Identified
1. **Long vertical gap & straight dashed line**: When intermediate optional levels (Department, Program, Year) have no nodes, `computeTidyTreePositions` still multiplies row Y by `LEVEL_ORDER` index (`idx * 138`), leaving a huge empty vertical gap with a long dashed line between Institution and Semester.
2. **Inconsistent routing & no shared sibling bus**: `getSmoothStepPath` computes each edge independently without a shared sibling bus Y, producing uneven elbows and uncoordinated paths.
3. **Low contrast & no semantic variants**: `rgba(255,255,255,0.22)` is faint on `#09090b`; there are no variants for skipped levels, child branch status (complete/attention/blocked), selected path, hover tooltips, ghost AI proposals, collapsed branches, or read-only mode.
4. **Always-visible grey dot handles**: Small `8px` grey dots sit on top/bottom regardless of hover/selection/read-only state and lack larger hit targets or focusability.
5. **No edge style preference or simplified large-graph mode**: No user setting for Rounded tree / Straight / Curved, and no LOD simplification.
