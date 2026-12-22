# Blueprint Canvas — Current State & Gap Analysis

## 1. Current State (`apps/web`, `apps/api`, `packages/*`)
- **Web Canvas (`apps/web/src/app/(designer)/projects/[id]/canvas/page.tsx`)**:
  - 506-line monolithic page component (not yet split into `features/canvas/`).
  - Header has only logo, title, `REV N SAVED` chip, Guided/Canvas toggle, Slotly AI button, and Validate button.
  - Graph renders raw styled React Flow default nodes (`INSTITUTION`, `SEMESTER · <name> (N sections)`, flat `SECTION` boxes) with no multi-level hierarchy (`Department`, `Program`, `Year of Study`, `Semester`, `Section`, `Batch`), no status dots, no progress bars, no warning badges, no selected floating toolbar, and no collapsed branch pills.
  - Left side is a minimal `"Add node"` box with `"+ Section"` only (no draggable palette cards per `InstitutionStructure` level, no dashed optional indicators).
  - Bottom-left uses unstyled default React Flow `<Controls />`; bottom-right uses plain `<MiniMap />`.
  - Right panel is a fixed-width inspector (no slim icon rail when collapsed).
- **Store & Socket (`apps/web/src/stores/blueprint-store.ts`, `blueprint.gateway.ts`)**:
  - Shares `BlueprintDocumentState` with Guided mode, queues ops offline in `localStorage`, and syncs via `/blueprint` Socket.IO namespace (`bp:join`, `bp:ops`, `bp:select`, `ai:prompt`, `ai:accept`, `ai:reject`).
  - `bp:ops` broadcasts `ops` and full `validation`, without node-level graph patches or layout sync.
- **API & Cache (`blueprint.controller.ts`, `blueprint.service.ts`, `blueprint-hot-cache.ts`)**:
  - Endpoints: `GET /blueprints/:id`, `GET /blueprints/:id/ops`, `POST /blueprints/:id/ops`, `POST /blueprints/:id/undo|redo|validate|auto-assign`, `GET|PUT /blueprints/:id/layout`.
  - Missing: `GET /blueprints/:id/graph` (with ETag `304`), `GET /blueprints/:id/nodes/:nodeId`, `GET /blueprints/:id/search`, node-scoped validation/readiness, and single-flight derived-view caching.
  - `BlueprintHotCache` exists with CAS `upsert` and tail-op rebuild, but is not yet wired to derived graph/readiness/node-detail views or single-flight deduplication.

## 2. Gaps Against Design B
- Header missing breadcrumb (`Projects / <name>`), project status chip, 4-step progress strip, `"Same data as Guided"` note, `"Autosaved ..."` text, and `"Save as template"` action.
- Missing `LevelRail` driven by `InstitutionStructure` levels (with optional dashed styling and counts).
- Missing custom `HierarchyNodeCard`, `HierarchyEdge`, floating node toolbar, collapsed branch pill, centered `BottomToolbar`, themed `MiniMap`, `ReadinessCard`, collapsible `RightInspector` with slim icon rail, and guided empty state.
- Missing hierarchy ops (`addHierarchyNode`, `renameHierarchyNode`, `duplicateHierarchyNode`, `moveHierarchyNode`, `removeHierarchyNode`) and shared parent-child drop rules.
