# Slotly Web Loading & UI Audit (`LOADING_AUDIT.md`)

**Date:** 2026-12-22
**Status:** **Resolved** for shared boundary, route groups, Dashboard, Resource Library, Resource Details, People, Analytics, Blueprint Canvas, Setup Wizard, Institution Structure/Settings, and Public Suspense boundaries.

## Resolution Summary

| Screen / Widget | Route | Resolution | Status |
|---|---|---|---|
| Root & Route Groups | `/*` | Route `loading.tsx` skeletons + `RouteErrorFallback` (`error.tsx`) across `(designer)`, `(admin)`, `(faculty)`, `(student)`, `(viewer)`, `(settings)`, `(onboarding)`, `(public)` | **Resolved** |
| Designer Dashboard | `/dashboard` | Per-widget skeletons (`StatCardSkeleton`, `CardSkeleton`) via `isSummaryLoading` & `isWizardLoading` | **Resolved** |
| Resource Library | `/resources` | `TableSkeleton` on initial load + `keepPreviousData` & `"Updating..."` on filter/page/sort changes | **Resolved** |
| Resource Details | `/resources/[kind]/[id]` | `DetailHeaderSkeleton` + `DataBoundary` | **Resolved** |
| People & Invitations | `/manage/people` | `TableSkeleton` on initial load + `keepPreviousData` & `"Updating..."` on tab/search | **Resolved** |
| Analytics Insights | `/analytics` | `StatCardSkeleton` + `ChartSkeleton` on initial load + `keepPreviousData` on term switch | **Resolved** |
| Blueprint Canvas | `/projects/[id]/canvas` | `CanvasSkeleton` (header, rail, graph, inspector) in both `loading.tsx` and `CanvasWorkspace` | **Resolved** |
| Setup Wizard | `/setup` | `WizardSkeleton` in both `(onboarding)/loading.tsx` and `SetupWizardView` | **Resolved** |
| Structure & Settings | `/setup/structure`, `/settings/institution` | `FormSkeleton` | **Resolved** |
| Public & New Resource Suspense | `/account-status`, `/reset-password`, `/verify-email`, `/resources/new` | `CardSkeleton` / `FormSkeleton` replacing raw `"Loading..."` | **Resolved** |
