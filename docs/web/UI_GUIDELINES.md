# Slotly Web UI Guidelines

## Design Tokens & Visual Rules
- Plain near-black background (`--bg-page: #09090b`), no decorative background grid lines.
- Outlined dark cards (`border-white/15`, `#111113`), uppercase mono small labels (`.mono-label`).
- Yellow (`#facc15`) is reserved exclusively for primary buttons, the `ly` in the `slotly` logo, and the Slotly AI mark.
- Every status indicator must include a text label alongside color.

## Component & Feature Conventions
- **Shared primitives (`apps/web/src/shared/ui/`)**: Built with `class-variance-authority` (`cva`) and `cn` (`clsx` + `tailwind-merge`). Do not duplicate button/table/toast primitives in feature folders.
- **Toasts (`shared/ui/sonner-toast.ts`)**: Use `notifySuccess`, `notifyWarning`, `notifyError(msg, requestId)`, and `notifyUndo`.
- **Dates (`shared/lib/date.ts`)**: Always use `formatInstitutionDate` / `formatRelativeDate` with the institution timezone instead of raw `Date` formatting in JSX.
- **Forms**: Use `react-hook-form` + `@hookform/resolvers/zod` with schemas imported from `@slotly/contracts`.
- **Tables**: Use `TanStackDataTable` (`shared/ui/tanstack-table.tsx`) with server-side pagination/sorting parameters.
- **Data States**: Wrap async views in `DataBoundary` (`shared/data-states/DataBoundary.tsx`) for consistent loading, error (with retry), empty, and success states.
