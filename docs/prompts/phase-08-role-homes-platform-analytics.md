# PHASE 8: ROLE HOMES, NOTIFICATIONS, ANALYTICS, REPORTS, DESIGNER DASHBOARD, SUPER ADMIN

Attach: `00-master-context.md`. PDF pages: Dashboard (designer), Faculty home, Student home, Viewer home, Availability, Notification centre, Analytics, Reports, Platform overview, Institutions, Usage and activity, Platform audit log, Support, Account menu variants.

## Goal
Finish every remaining role-specific screen and cross-cutting feature.

## 8.1 Designer dashboard
Greeting, counts (faculty, subjects, rooms, sections), current project card with 6-stage workflow bar and readiness bars, warnings link, Open blueprint / Generate buttons, setup checklist, recent activity (from audit), faculty workload bars, generating banner (Phase 6), setup-incomplete states (Phase 2). Counts via read-through cache with write-through updates; workload counters updated incrementally (`HINCRBY` from events), not recomputed per request.

## 8.2 Faculty
- Home: stats (weekly load 17/20, sections, departments, free periods 15), Next class, Today list, **My timetable across the whole institute** (cells like "OS · CSE-B · 102", department filter chips, ECE tint, hatched unavailable periods). Download PDF.
- **Availability change request (new rule)**: faculty cannot silently alter availability that published timetables depend on. They submit a request (periods + reason). The Designer sees it in Notifications/Availability inbox, with impact preview ("affects 2 classes in published v3") and Accept / Decline. Accept updates the resource (Phase 3 write-through) and flags affected drafts; declined gets a reason. This is **not** a publish-approval workflow. It only governs availability data. Log an entry in `docs/GAPS.md` that the product owner must confirm this rule.
- Navbar: Home, My timetable, Availability. Nothing else is routable.

## 8.3 Student and Viewer
- Student home: Next class, Today, week grid with lab blocks highlighted, Subjects with faculty, Download PDF. Own section only (server-enforced).
- Viewer home: hierarchy sidebar **showing only shared branches** (search above), read-only weekly/daily timetable, "Published · Autumn 2026 · v2" + Read-only tag, Export PDF / Excel. Also build the Faculty and Room browse tabs limited to what is shared.
- Mobile-friendly layouts for Student and Faculty homes (they are the most likely mobile screens): single-column today list, swipeable day tabs.

## 8.4 Notification centre
- `notifications` collection per user: type (generation finished/failed, published, role/account change, conflict after an edit, workload alert, availability request/decision, weekly digest), unread flag, link, ts. Filters All / Publishing / Generation / Workload / Unread, Mark all read, Activity history.
- Delivery: in-app via Socket.IO `/user` namespace, email via Brevo per the user's preferences (instant / daily / weekly). Daily digest cron. Read marks are write-behind.

## 8.5 Analytics and reports
- Analytics: efficiency, conflicts, unallocated subjects, avg free periods, faculty workload, room utilisation, period-utilisation heatmap, "needs attention" list. Computed by nightly rollups + refresh-ahead cached snapshots; this-term vs last-term switch. Show only metrics actually computable.
- Reports (six): faculty workload, room utilisation, unallocated subjects, section timetables, publishing history, conflict summary, each Export PDF / Excel (async job), generated timestamp.

## 8.6 Super Admin console (platform scope only)
- Overview: institutions, active users, generations today, failed jobs, generations-this-week chart, newest institutions, open feedback.
- Institutions: list with Designer, users, status, plan; **Suspend / Reactivate / Deactivate** with confirm dialogs and mandatory reason; effect = immediate sign-out of everyone in that institution (Phase 1 kick) and the account-status screen on next login. **No "Add institution"** (created by sign-up).
- Usage and activity: queue depth, avg generation time, failed jobs (reason, institution, Logs / Retry read from the dead-letter view), workers, recent jobs. Never shows timetable content.
- Platform audit log (actor, action, target; export CSV).
- **Support** page (not drawn yet; design it in the same style): cases list, open case, and a **time-boxed, consented, audited support-access flow**: the institution's Designer grants access for N hours; Super Admin sees a banner while impersonating read-only; every action is audit-logged; auto-expires. Without a grant, Super Admin has zero access to content (test).
- Template review queue for public templates (approve/reject with reason), feedback inbox.

## 8.7 Compliance basics
Per-institution data export, student data deletion/anonymisation request flow, consent text for minors (schools; India DPDP Act considerations noted in `docs/COMPLIANCE.md` for legal review), institution time zone used everywhere dates/"NOW" are shown.

## Acceptance criteria
- Every role sees only its navbar and routes; a route-matrix e2e test visits every route as every role and asserts 200/403 as designed.
- A Faculty availability request round-trips: request -> Designer accepts -> draft flagged -> published untouched.
- Suspending an institution blocks all of its users within seconds; reactivating restores access.
- Super Admin cannot read timetable content without an active grant.

## Tests
Route/role matrix, availability-request flow, analytics rollup correctness vs seeded data, notification delivery preferences, support-grant expiry.
