# SLOTLY: MASTER CONTEXT (paste or attach this at the start of EVERY phase)

You are building **Slotly**, a multi-tenant SaaS for schools and colleges. Institutions configure academic data, create timetable projects, validate a Blueprint, generate timetable alternatives with a solver, edit, and publish.

## Inputs you must read first
- `docs/` : feature list, rules, architecture notes (the source of truth for behaviour).
- `docs/ui/slotly-screens.pdf` : the approved UI. Analyse the page for every screen you build. Match layout, copy, labels, states and sample data. Do not invent screens or rename things.
- If the PDF and a phase prompt disagree, stop and list the conflict. Do not guess.

## Work method (applies to every phase)
1. Read this file, the phase prompt, and the PDF pages it names.
2. Write a short plan (files, modules, risks) before coding.
3. Build in small vertical slices. Run lint, typecheck and tests after each slice.
4. Finish the phase's **Acceptance criteria** and **Tests** before stopping. Do not start the next phase.
5. End with a report: what was built, what was skipped and why, open questions, how to run it.
6. Never leave TODOs that break a feature. Mark deliberate gaps in `docs/GAPS.md`.

## Roles (exactly five)
| Role | Scope | Can | Cannot |
|---|---|---|---|
| Super Admin | Platform | See institutions, usage, jobs; suspend / reactivate / deactivate institutions; platform audit log; support | Create institutions, see timetable content, manage academic data, publish |
| Designer | One institution | Everything inside the institution: setup, people, resources, projects, Blueprint, generate, edit, publish | See other institutions or platform data |
| Faculty | Own | View own classes across the institute; request availability changes | Edit anything else |
| Student | Own section | View own section timetable and subjects | See faculty/room timetables, drafts |
| Viewer | Shared scope | Read published timetables explicitly shared with them; export | See drafts, resources, anything unshared |

There is **no Institution Admin** and **no approval workflow** (no queues, approve/reject, pending states). Designers publish directly.

## Account rules
- Public sign-up never offers a role. The first person creating an institution becomes its **Designer and owner**.
- Everyone else joins by Designer invitation. The role is fixed by the invitation. Invitations expire in 7 days.
- Email must be verified. Suspended / deactivated accounts get a clear status screen and no access.
- One account can belong to many institutions with a **different role in each** (`memberships`).
- The last Designer cannot be removed. The owner must transfer ownership before leaving.
- A faculty profile is a resource, not a login. "Login access" links a user to the profile. No second record.

## Master workflow
Sign-up, Verify email, Create institution, Designer dashboard, Institution setup, Project, Blueprint, Blueprint validation, Generation, Compare, Edit, Final validation, Save version, Publish, Faculty/Student/Viewer access.
Project statuses: Draft, In Progress, Ready to Publish, Published, Archived.
Version statuses: Draft, Validated, Published, Archived.

## Core domain rules
- **Institution Structure** is the single source for the hierarchy and the timetable defaults (working days, day start, periods per day, period duration, breaks, lunch). Levels other than Institution and Section/Class-equivalent are optional and renamable (University, College, School, Coaching centre, Sections only, Custom).
- Defaults are **copied** into a project, never shared. Later changes show an UPDATED notice with Keep / Apply.
- A project works from an immutable **snapshot** (structure, defaults, resources, availability, strength). A published timetable is an immutable snapshot; edits create a new draft version.
- Archived resources cannot be used in new projects. Nothing is hard-deleted. Existing drafts are flagged. Published timetables never change.
- The Blueprint asks only for what is missing or changed. Slotly **never invents** subjects and **never assigns unqualified faculty**.
- Guided and Canvas modes read and write the **same data**. Canvas positions live in a separate layout collection.
- Workload is stored and shown in **periods per week**.
- Academic year, Year of study, Semester and Term are four different things. Never mix them.

## Constraints
- 12 hard rules (never violated): no faculty / room / section double-booking; faculty availability; room availability; fixed classroom used for regular classes (does not fill every period); lab blocks consecutive; room capacity fits strength; room type and equipment match; faculty qualified; all mandatory periods scheduled; faculty workload hard limit (the only CONFIGURABLE one; off turns it into a warning).
- Soft preferences (8): High / Medium / Low / off. They are goals, never guarantees.
- A project may tighten a limit but never break a mandatory institution rule.
- Blocking errors lock Generate. Warnings never block.
- Every generated alternative is re-validated independently. Invalid options are not ranked, not recommended, not publish-ready.
- Show only metrics actually calculated. Progress estimates say "not available" when unreliable.

## Architecture (non-negotiable)
- Monorepo (pnpm + Turborepo):
  `apps/web` (Next.js App Router, TS, Tailwind, shadcn, React Flow, dnd-kit, TanStack Query) ·
  `apps/api` (NestJS modular monolith) · `apps/worker` (BullMQ processors + schedulers) ·
  `services/solver` (Python, OR-Tools CP-SAT) ·
  `packages/contracts` (Zod schemas, DTO + event interfaces) · `packages/ops` (op types + `applyOps` / `applyTimetableOps` reducers) · `packages/validation` (rule engine, TypeScript) · `packages/config`.
- **Ports and adapters.** Domain and application layers import only interfaces: `ICache`, repositories, `IUnitOfWork`, `IJobQueue`, `IScheduler`, `IEmailProvider` (Brevo), `ILlmProvider` (LangChain + Groq), `ISolver`, `IRealtimeBroadcaster` (Socket.IO + Redis adapter), `IObjectStorage`, `IPdfRenderer`, `IAuditLog`, `IOutbox`, `IClock`, `IIdGenerator`. Each has a real adapter and an in-memory fake, bound in one composition root. A boundary lint (dependency-cruiser or eslint-plugin-boundaries) fails the build on violations. One shared contract-test suite runs against every adapter.
- **MongoDB** (replica set, transactions for publish and project creation + snapshot). No row-level security, so a base repository **always** adds `institutionId`; every index starts with `institutionId`; a test calls each repository method with the wrong tenant and expects nothing.
- **Redis**: cache, pub/sub, Socket.IO adapter, BullMQ.
- **One command path** for Blueprint and timetable editing: typed ops, one reducer shared by browser, server and AI dry-run. UI edits and AI edits use the same endpoint.
- **Op log is write-through**: append to `bp_ops` / `tt_ops` with `w:majority` **before** acking. Materialized state may be written behind. Ops carry `schemaVersion` forever; write upcasters. Process ops **in order per draft** (single queue/actor keyed by draftId).
- **Caching** (phased): entity-per-key with a version `v`; update in place with compare-and-set; tombstones for deletes; invalidate only for bulk changes and permission changes. Write-behind only for read marks, last-seen and usage counters. Never cache past a permission change.
- **LLM never decides validity.** The solver generates; `@slotly/validation` decides. The AI only proposes ops, dry-run validated, applied after user approval.
- **Email** only through `IEmailProvider` (Brevo), via an outbox + worker, never inline. Webhook updates delivery state. Hard bounces and unsubscribes go on a suppression list.
- Idempotency keys on every mutating call. Dead-letter queues for all queues.

## UI rules
- Keep the existing look: near-black grid background, outlined cards, **top navbar** (not a sidebar), mono uppercase small labels. **Yellow only on primary buttons, the "ly" in the logo, and the Slotly AI mark.** Statuses: In Progress / Generating = blue, warning = amber, error = red, success = green, everything else neutral.
- Navbar per role: Designer = Dashboard, Setup, Timetables, Analytics, Manage + role chip + avatar. Faculty = Home, My timetable, Availability. Student = Home, My timetable, Subjects. Viewer = Browse, Export. Super Admin = Overview, Institutions, Usage, Audit log, Support.
- Every screen has real empty, loading, success, error and warning states. Desktop first, responsive-aware. Use the exact terminology in the PDF.
- Blueprint screens: 4 steps (Academic setup, Subjects & curriculum, Resources, Review & finish). Workflow bar elsewhere: Blueprint, Validate, Generate, Compare, Edit, Publish.

## Quality bar
- TypeScript strict. Zod validation at every boundary. No `any` in domain code.
- Every endpoint: authn, authz (CASL), tenant filter, input validation, audit entry for state changes, tests.
- Unit tests for domain, integration tests (Testcontainers Mongo + Redis), e2e tests for core flows (Playwright).
- Accessibility: keyboard navigation, focus rings, labels, colour never the only signal (each severity also has a text label).
- Seed script producing the sample data seen in the PDF (Aditya Institute, Dr. Rao 17/20, CSE-A 62, etc.).
