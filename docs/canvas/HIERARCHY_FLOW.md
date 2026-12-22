# Hierarchy Levels Flow

## Connected Rail & Canvas Design
- **Single source of truth**: Level keys, full labels (e.g. `Year of study`), optional flags, and counts come from `Institution Structure` (`graph.levels`), never hard-coded.
- **Level bands** (`LevelBandsLayer.tsx`): Subtle horizontal bands move and zoom with the React Flow viewport (`useViewport`), showing the full level label and optional badge at the left edge.
- **Rail-to-canvas interactions**:
  - Hovering a level card highlights its band and dims unrelated nodes/bands.
  - Clicking a level card focuses/zooms the viewport to nodes of that level.
  - Double-clicking selects all nodes of that level.
  - Dragging a level card highlights valid parent nodes on the canvas; dropping converts screen coordinates via `screenToFlowPosition` and creates the node through the shared blueprint op path.
  - Keyboard: roving `tabIndex` with `ArrowUp`/`ArrowDown` navigation and `Enter`/`Space` to add a node under the selected or first valid parent.
- **Canvas-to-rail feedback**:
  - Selecting a node highlights its level card and displays the ancestor breadcrumb (`Institution / ... / Selected`) in the rail header.
  - Level cards show status dots when any node of that level is blocked or has warnings, plus a soft pulse when a required level has `0` nodes.
- **Header-safe docking**: The AI drawer docks below `<CanvasHeader />` (`top-[53px]`) so header controls (`Autosaved`, `Slotly AI`, `Save as template`, `Validate Blueprint`) are never obscured.
