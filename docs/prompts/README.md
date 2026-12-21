# Slotly build prompts for Antigravity

Eleven phase prompts plus one master context. Run them in order.

## How to use
1. Put in your repo: `docs/` (feature list, rules, architecture) and `docs/ui/slotly-screens.pdf`.
2. For each phase, give the agent **two files**: `00-master-context.md` and that phase's file.
3. Tell it: "Analyse the PDF pages listed in the phase, plan first, build in slices, and finish the acceptance criteria and tests before stopping."
4. Review the agent's end-of-phase report before starting the next phase.
5. Keep `docs/GAPS.md` open. Every phase appends deliberate gaps and open questions.

## Order
| File | What it delivers |
|---|---|
| 00-master-context.md | Shared rules, roles, architecture, UI rules (attach every time) |
| phase-00-foundation.md | Monorepo, ports/adapters, contracts, CI, design system |
| phase-01-auth-tenancy-invitations.md | Auth, memberships, invitations, Brevo email |
| phase-02-institution-setup-people.md | Wizard, Institution Structure, settings, People, roles, audit |
| phase-03-resource-library.md | Faculty, subjects, rooms, availability, import/export |
| phase-04-projects-blueprint-guided.md | Projects, snapshots, ops engine, validation, Guided Blueprint, templates |
| phase-05-realtime-canvas-caching.md | Socket.IO blueprint, Canvas, autosave, caching P1 |
| phase-06-constraints-validation-solver-generation.md | Constraints, solver, generation pipeline, history |
| phase-07-compare-editor-publish.md | Compare, socket editor, final validation, versions, publish, live views |
| phase-08-role-homes-platform-analytics.md | Role homes, notifications, analytics, reports, Super Admin |
| phase-09-ai-assistant.md | LangGraph + Groq assistant with guardrails |
| phase-10-hardening-release.md | Security, chaos, performance, observability, deploy |

## Decisions already built into the prompts (change before you start if you disagree)
- Op log is written through to MongoDB before acking; only derived state is written behind.
- Ops are processed in order per draft; ops carry a schema version.
- Caching is phased (P0 in Phase 3, P1 in Phase 5, P2 only if metrics justify it).
- Faculty availability changes are a request a Designer accepts (not a publish approval).
- Institution delete is a 14-day soft delete.
- Super Admin gets content access only through a time-boxed, consented support grant.
