# Shared Resource Forms Pattern (`apps/web`)

## 1. Shared Building Blocks (`apps/web/src/shared/ui`)
- **`FormSection`** (`form-section.tsx`): Section card with anchor `id`, section number (`01`, `02`, ...), title, description, right-aligned status badge (`not_started` | `complete` | `warning` | `error` with icon + label), mobile collapse toggle, and optional footer hint.
- **`FormGrid` & `FormCol`**: Responsive 12-column grid (`grid-cols-1 sm:grid-cols-12`) with field spans (`3`, `4`, `5`, `6`, `7`, `8`, `9`, `12`).
- **`InlineActionInput`**: Uniform `h-10` input with right-edge inline icon adornment (used for Faculty ID suggest).
- **`NumberStepper`**: Uniform `h-10` `-`/`+` numeric stepper with `min`, `max`, and optional empty support.
- **`Combobox`** (`combobox.tsx`): Searchable keyboard-accessible dropdown replacing all native `<select>` elements, with optional `allowClear` and inline `onAddNew`.
- **`SectionNav` & `CompletenessCard`** (`section-nav.tsx`): `IntersectionObserver` scroll-spy navigation (sticky vertical rail on desktop, horizontal scroll strip on mobile/tablet) and completeness checklist.
- **`FormActionBar`** (`form-action-bar.tsx`): Full-width bottom bar with top border and backdrop blur, status text on the left, and `Cancel` / `Save and add another` / `Save ...` on the right. Paired with `pb-28` on `ResourceFormLayout` so no content is ever hidden.
- **`StatusBanner`**: Unified error/warning/info banner with icon, message, optional `requestId`, and `Retry` button.

## 2. Shared Layout (`apps/web/src/features/resources/components/resource-form-layout.tsx`)
`ResourceFormLayout` renders:
- Breadcrumb (`Setup / Resource library / <Kind> / <Title>`)
- Page header + neutral segmented `Faculty | Subject | Room` tab switcher (linkable via `/resources/new?kind=...`)
- 3-column desktop grid (`220px` left rail, `minmax(0,1fr)` center form, `280px` right live summary card)
- Top error summary banner with clickable field-focus links on failed submit

## 3. Adding a New Resource Form
1. Define the Zod create/update schemas in `@slotly/contracts`.
2. Create `<Kind>Form` using `react-hook-form` + `zodResolver(Schema)`.
3. Wrap sections in `<ResourceFormLayout kind="..." sections={...} completeness={...} summary={...}>`.
4. Render `<FormSection>` + `<FormGrid>` + `<FormCol>` + `<FormField>` + `<Combobox>` / `<NumberStepper>` / `<InlineActionInput>`.
5. Render `<FormActionBar>` outside `<ResourceFormLayout>` inside `<form>`.
