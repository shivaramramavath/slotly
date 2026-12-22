# Slotly Code Map

## Monorepo Structure
- `apps/api` — NestJS API (auth, tenancy, institution, resources, projects, blueprint, solver orchestration, publishing, notifications, analytics, AI).
- `apps/web` — Next.js 15.5 App Router frontend (feature-sliced under `src/features/*`, shared UI/hooks/boundaries under `src/shared/*`). See `docs/web/RENDERING_STRATEGY.md` for static/SSR/Suspense/parallel & intercepting route architecture.
- `apps/worker` — BullMQ background worker (generation, import/export, email, outbox relay, rollups, maintenance).
- `packages/config` — Centralized Zod-validated configuration schemas (`AppConfigService`, `clientEnv`).
- `packages/contracts` — Shared Zod request/response schemas and DTOs.
- `packages/ops` — Pure blueprint & timetable op reducers, hierarchy config (`LEVEL_ORDER`, `canDropUnderParent`), and types.
- `packages/validation` — Deterministic blueprint and timetable rule evaluators (`evaluateBlueprint`, `blueprint-rules.ts`).
- `services/solver` — Python OR-Tools CP-SAT solver microservice.

## Blueprint Canvas & AI (`apps/web/src/features/canvas` & `ai-assistant`)
- `components/CanvasWorkspace.tsx` — Main React Flow workspace, drag/drop, row-locking, error boundaries, render-loop guard.
- `components/CanvasHeader.tsx` & `components/header/*` — 56px 3-zone Blueprint header (`HeaderBreadcrumb` with inline rename, `HeaderStepIndicator` with line connectors & responsive dropdown, `HeaderSyncStatus` with Saved/Saving/Offline/Sync failed + Retry, `HeaderActions` with Slotly AI, More menu, and Validate Blueprint).
- `components/LevelRail.tsx` & `components/LevelBandsLayer.tsx` — Compact Hierarchy Levels rail with level icons, disabled tooltips, and non-overlapping left-edge level labels.
- `components/HierarchyNodeCard.tsx` & `components/HierarchyEdge.tsx` — Memoized node cards (section/subject counts, hover/selected add-child button, strict completion status) and token-driven edges (solid required/skipped, dashed optional, root-to-selected path highlight).
- `components/BottomToolbar.tsx` & `components/CanvasOverlays.tsx` — Grouped canvas toolbar with shortcut tooltips and legend popover, plus collapsible `ReadinessCard` opening Checks.
- `components/RightInspector.tsx` — Node configuration sidebar (`General`, `Resources`, `Constraints`, `Checks`) backed by `model/inspector-models.ts` (`IConstraintDefinition`, `ICheckEvaluator`, `computeSetupChecklist`).
- `components/ResourcePickerList.tsx` & `model/resource-picker.ts` — Reusable `IResourcePickerAdapter` / `BaseResourcePickerAdapter` and `SubjectsPickerAdapter`, `FacultyPickerAdapter`, `RoomsPickerAdapter` with sub-tabs, inheritance, department/room-type filters, auto-fill, and coverage warnings.
- `components/AiAssistantDrawer.tsx` & `features/ai-assistant/api/ai-stream.api.ts` — Standalone bottom-anchored conversational AI drawer with SSE streaming, intent routing, thread history, and CSV/TSV/TXT/JSON extraction.

## Blueprint & Projects Backend (`apps/api/src/modules`)
- `blueprint/domain/room-allocation.service.ts` — `RoomAllocationService` (`IRoomAllocationService`): centralized Semester/Batch room pool resolution, capacity/conflict checks, and restriction enforcement.
- `blueprint/application/blueprint-graph.service.ts` — Derives canvas nodes/edges (root `inst` node uses institution name + pluralized summary).
- `projects/application/projects.service.ts` — Infers initial semester from project name/input rather than hardcoding.

## AI Backend (`apps/api/src/modules/ai`)
- `domain/intent.ts` — `classifyAiIntent`, `stripPiiFromText`, `parseStructuredAttachment`.
- `domain/llm-provider.port.ts` — `ILlmProvider` (`plan`, `explain`, `streamChat`) and `IAiProposalStore`.
- `application/ai-agent.service.ts` — SSE streaming orchestrator, cancellation registry, thread/message/feedback/attachment handlers.
- `presentation/ai.controller.ts` — `/ai/projects/:projectId/stream`, `/ai/runs/:runId/cancel`, `/ai/budget`, `/ai/projects/:projectId/threads`, `/ai/threads/:threadId/*`, `/ai/attachments/parse`.
