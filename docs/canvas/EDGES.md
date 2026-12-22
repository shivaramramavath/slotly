# Blueprint Canvas Edges

## Design Tokens (`apps/web/src/app/globals.css`)
All edge colours, widths, dash patterns, corner radii, and handle colours are controlled via CSS variables on `:root`:
- `--edge-width` (`1.5px`), `--edge-width-highlight` (`2px`), `--edge-radius` (`14px`)
- `--edge-dash-optional` (`6 4`), `--edge-dash-skipped` (`2 4`)
- `--edge-color-required`, `--edge-color-optional`, `--edge-color-skipped`, `--edge-color-highlight`, `--edge-color-dimmed`, `--edge-color-ghost`
- `--edge-status-complete`, `--edge-status-attention`, `--edge-status-blocked`
- `--edge-handle-bg`, `--edge-handle-border`, `--edge-handle-active`
- Motion: `.slotly-edge-animated` uses `@keyframes slotly-edge-flow`, automatically disabled under `@media (prefers-reduced-motion: reduce)`.

## Edge Variants (`apps/web/src/features/canvas/components/HierarchyEdge.tsx`)
| Variant | Trigger | Visual |
|---|---|---|
| Required | `optional: false` | Solid neutral line (`--edge-color-required`) |
| Optional | `optional: true` | Dashed line (`--edge-dash-optional`), lower contrast |
| Skipped-level | `skippedLevels.length > 0` | Dotted line (`--edge-dash-skipped`) + `"skips ..."` pill button |
| Child status | `childStatus` | Status accent on last segment + `4px` target dot + icon in hover tooltip |
| Selected path | `isSelectedPath: true` | Brighter `--edge-color-highlight`, `2px` width; non-path edges dim |
| Ghost (AI) | `isGhost: true` | Dashed `--edge-color-ghost`, animated flow, 72% opacity |
| Read-only | `readOnly: true` | No hover tooltip, no focusable hit path, no handles |
| Simplified LOD | `visibleEdges > 60` or `zoom < 55%` | Skips labels, tooltips, status segments, and animations |

## Path Algorithm (`apps/web/src/features/canvas/model/edge-path.ts`)
- **Rounded tree** (`mode: 'rounded-tree'`, default): Vertical drop from parent bottom `(sourceX, sourceY)` to shared sibling `busY`, quadratic `Q` rounded corners (radius clamped to half horizontal/vertical span), horizontal bus, rounded corner into child top `(targetX, targetY)`. Straight vertical segment when `|targetX - sourceX| < 1`.
- **Fallback curve**: When `targetY <= sourceY + 12` (nodes positioned horizontally or inverted with row-lock off) or `mode === 'curved'`, falls back to a smooth cubic bezier `C`.
- **Straight** (`mode: 'straight'`): Direct `M ... L ...` segment.
- Edge style preference is stored per user in `localStorage` (`slotly:canvas-edge-mode`) via the BottomToolbar More menu.

## Adding a New Variant
1. Add any new CSS tokens in `apps/web/src/app/globals.css`.
2. Add the boolean/enum field to `HierarchyEdgeData` in `HierarchyEdge.tsx` and compute it in `CanvasWorkspace.tsx`.
3. Map the variant to stroke/dash/marker in `HierarchyEdge.tsx` (never use yellow for edges) and add a unit/component test in `edges.test.tsx`.
