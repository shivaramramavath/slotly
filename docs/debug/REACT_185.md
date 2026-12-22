# Minified React Error #185 — Diagnosis & Safeguards

## Root Cause
React error `#185` (*Maximum update depth exceeded*) occurred in `CanvasWorkspace` (`apps/web/src/features/canvas/components/CanvasWorkspace.tsx`) due to a circular `useMemo` + `useEffect` dependency:
1. `derivedNodes` and `rfEdges` were returned from a single `React.useMemo` whose dependency array included `rfNodesState`.
2. A `React.useEffect` synced `derivedNodes` into `rfNodesState` via `setRfNodesState(...)`.
3. Calling `setRfNodesState` created a new `rfNodesState` reference -> recomputed `derivedNodes` -> triggered the `useEffect` again -> infinite render loop.

## Fixes Applied
1. **Separated `useMemo` boundaries** in `CanvasWorkspace.tsx`:
   - `visibleNodes` / `visibleEdges` / `fallbackPos` depend only on `[graph, collapsedIds]`.
   - `derivedNodes` does **not** depend on `rfNodesState`.
   - `rfEdges` reads `rfNodesState` for live sibling `busY` routing without mutating or re-deriving `derivedNodes`.
2. **Socket patch idempotency** in `useBlueprintStore`: incoming `bp:ops` / `bp:join` updates with `rev <= get().rev` are ignored so duplicate socket echoes never trigger state updates.
3. **Production source maps**: enabled `productionBrowserSourceMaps: true` in `apps/web/next.config.ts`.
4. **Development render-loop safeguard**: added `useRenderLoopGuard` (`apps/web/src/shared/hooks/useRenderLoopGuard.ts`) to warn if a component renders more than 40 times in 500ms.
5. **Isolated Error Boundaries**: wrapped the canvas, left rail, right inspector, and AI drawer in `CanvasErrorBoundary` (`apps/web/src/shared/data-states/CanvasErrorBoundary.tsx`) with Retry and Copy error details actions.
