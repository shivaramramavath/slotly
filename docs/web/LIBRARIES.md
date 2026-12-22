# Slotly Web Libraries & Compatibility Matrix

All packages below are verified compatible with **Next.js 15.5 (`react` 19.0, `tailwindcss` 3.4)**.

| Library | Role | Replaces |
|---|---|---|
| `axios` | Configured HTTP client (`shared/api/http-client.ts`) | Hand-written `fetch` wrapper in `lib/api-client.ts` |
| `class-variance-authority` | Variant styling (`cva`) for `shared/ui` | Ad-hoc conditional class maps |
| `sonner` | Toast notifications (`notifySuccess`, `notifyError`) | Custom `components/ui/toast.tsx` |
| `next-themes` | Dark theme provider (`defaultTheme="dark"`) | Static `<html className="dark">` |
| `@tanstack/react-table` | Server-driven sorting/filtering/pagination DataTable | Hand-rolled table rendering |
| `react-hook-form` + `@hookform/resolvers` + `zod` | Contract-validated forms | Uncontrolled `useState` form boilerplate |
| `date-fns` + `date-fns-tz` | Institution-timezone date & relative formatting | Raw `new Date().toLocaleTimeString()` |
| `react-error-boundary` | Route/widget error boundaries | Ad-hoc `try/catch` UI fallbacks |
| `use-debounce` | Search/filter input debouncing | Manual `setTimeout` timers |
| `msw` (dev) | HTTP mocking in Vitest unit tests | Unmocked or skipped client tests |
