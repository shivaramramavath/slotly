# Blueprint Canvas Interactions

## Dragging & Positioning
- **Smooth drag**: `onNodesChange` applies `applyNodeChanges` on every frame so nodes track the cursor at all zoom levels (35%–175%).
- **Layout persistence**: Positions are local during drag and persisted via `saveCanvasLayout` only on `onNodeDragStop` (batched for multi-select).
- **Cancel drag**: Pressing `Escape` while dragging restores pre-drag node positions and skips persistence.
- **Lock to level rows**: Optional toolbar toggle (`Lock to level rows`) constrains vertical (`y`) movement to the node's hierarchy row while allowing horizontal (`x`) reordering.
- **Keyboard nudge**: When a node is selected and no input is focused, `ArrowLeft` / `ArrowRight` / `ArrowUp` / `ArrowDown` nudges the node by `16px` (`40px` with `Shift`, vertical locked when row-lock is enabled) and saves layout.
- **Fit view**: Runs once on initial load with safe padding; double-clicking empty canvas or clicking the toolbar Fit button re-fits without altering saved positions.

## Hierarchy Palette & Drop Rules
- **Parent-child hierarchy**:
  - `institution` -> `department` / `program` / `year` / `semester` / `section`
  - `department` -> `program` / `year` / `semester` / `section`
  - `program` -> `year` / `semester` / `section`
  - `year` -> `semester` / `section`
  - `semester` -> `section`
  - `section` -> `batch`
- **Palette drag**: Dragging a level card highlights valid target parent nodes on the canvas and dims invalid targets. Dropping converts screen coordinates with `screenToFlowPosition`, locates the node under the cursor (or falls back to the selected valid parent), and inserts the child near the parent without moving existing nodes.
- **Keyboard add**: Pressing `Enter` or `Space` on an enabled palette card adds a child under the currently selected node (if valid) or the first valid parent node.
- **Disabled levels**: If no valid parent exists on the canvas yet, the level card is disabled with an `"Add <parent> first"` helper and tooltip.

## Inspector & Pickers
- All inspector pickers (Subject, Faculty, Room, Fixed Room) use a searchable `Combobox` (no native `<select>` elements).
- Faculty picker groups qualified faculty (`Allocated / Max hrs`, availability match) separately from ineligible faculty (`disabled` with reason).
- Room picker shows human-readable room types (`Classroom`, `Computer lab`, `Science lab`, `Seminar hall`, etc.) and capacity vs section strength.
