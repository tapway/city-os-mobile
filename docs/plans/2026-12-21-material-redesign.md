---
issue: 35
---

# Material redesign with role-based Work, Map tab and Report improvements

## Plan: City OS Mobile Material redesign

**Goal:** Ship the approved Material mock in the PWA: a 5-slot dock, a Work inbox for each role, role actions on the ticket screen, a camera snapshot, a Map tab and a better Report form, with no attendance anywhere.
**Tech stack:** React 19 + TypeScript, Konsta UI 5.6 (switching from the iOS to the Material theme), Tailwind v4, TanStack Router and Query, Vitest. MapLibre GL is new, for the Map tab only.
**Related skills needed:** tdd, verification, frontend-verify, pr
**Estimated tasks:** 16

Design sources: the mock (`projects/city-os-mobile/mock-material/src/main.jsx` in the work folder, live at the claude.ai mock link in the brief), the brief (`city-os-mobile-material-redesign-brief.md`), and `docs/brainstorming/role-flows-and-dock.md` (accepted).

### Assumptions
- City Help staging serves every endpoint below as read from its code on 21 Dec. None of them has been called live yet, because the DBKL box was unreachable over NetBird. Task 1 checks them before any screen depends on them.
- Roles come from the access token (`SessionUser.roles`). The five City Help roles map to inboxes:
  - `handling_staff` → Engineer
  - `intake_officer` → Operator
  - `dispatch_officer` → Dispatcher
  - `reviewer` → Reviewer
  - `management` → Supervisor
- Dispatch assigns a ticket to a **department**, not a person. City Help's `assign` action sets the assignee to the caller (`app/core/fsm.py`), so the assign sheet lists departments from `GET /api/v1/departments` and sends `assign_department` with `department_id`. The mock's staff list changes to match.
- City Help has no "created by me" filter, so for now the Operator inbox lists tickets in the intake stage (`stage=intake`). A true "My Reports" needs a City Help change and is out of scope here.
- City Help has no date filter on the list (open as tapway/city-help-2.0#398). The time range filters the loaded page on the phone, raised to `limit=200` (the server maximum) while a range is set.
- The CCTV picker needs tapway/city-help-2.0#416. Until that ships, the picker is hidden, decided by whether `GET /api/v1/cameras/options` returns 404.
- The Map tab shows the current inbox's tickets that have coordinates, not the unscoped `/api/v1/map/pins`. Tiles come from OpenFreeMap's dark style, which needs no key, the same as City Help web.

### Simpler Alternative Considered
Restyle the existing screens in place (iOS theme, Barlow font) and add only the role chips. That was rejected because the user chose Android Material for every screen. The mock already uses the same libraries as the app (Konsta, Tailwind, lucide), so this plan ports the mock's components, not a new design. The Map tab is the only new dependency.

### File Map
```
MODIFY  apps/pwa/index.html                         Roboto + Manrope digits font links
MODIFY  apps/pwa/src/main.tsx                       App theme="material"; /map route
MODIFY  apps/pwa/src/styles.css                     fonts, .num, dock, chip row, banner, map pin styles
MODIFY  apps/pwa/src/routes/__root.tsx              5-slot dock, + for intake only, auto-hide on scroll
CREATE  apps/pwa/src/lib/dock-scroll.ts             dockHidden(prevY, y, hidden)
CREATE  apps/pwa/tests/dock-scroll.test.ts
MODIFY  apps/pwa/src/routes/profile.tsx             remove AttendanceCard
MODIFY  apps/pwa/src/lib/help-api.ts                remove attendance calls; add list stage/sort, SLA fields, review, nudge, assignDepartment, departments, snapshot, dedup, camera options
CREATE  apps/pwa/tests/help-api-roles.test.ts
CREATE  apps/pwa/src/lib/work-inbox.ts              INBOXES, inboxRoles(roles), inboxQuery(role, chip)
CREATE  apps/pwa/tests/work-inbox.test.ts
CREATE  apps/pwa/src/lib/time-range.ts              TIME_RANGES, inRange(ticket, range, now)
CREATE  apps/pwa/tests/time-range.test.ts
MODIFY  apps/pwa/src/routes/tickets.tsx             Work screen: role switch, inbox chips, time chip, rows
CREATE  apps/pwa/src/lib/role-actions.ts            mainActions(role, ticket)
CREATE  apps/pwa/tests/role-actions.test.ts
MODIFY  apps/pwa/src/routes/ticket.$id.tsx          role action bar, assign/review/nudge sheets, camera card
CREATE  apps/pwa/src/routes/camera-snapshot.tsx     CameraCard
CREATE  apps/pwa/src/routes/map.tsx                 MapPage (lazy-loaded MapLibre)
MODIFY  apps/pwa/package.json                       maplibre-gl
CREATE  apps/pwa/src/lib/coords.ts                  formatCoords(lat, lng)
CREATE  apps/pwa/tests/coords.test.ts
MODIFY  apps/pwa/src/routes/create-ticket.tsx       duplicate banner, CCTV picker, 4-decimal coordinates
CREATE  apps/pwa/src/routes/camera-picker.tsx       CameraPicker
MODIFY  apps/pwa/src/i18n/en.ts, apps/pwa/src/i18n/ms.ts   new labels (Title Case), remove attendance labels
MODIFY  apps/pwa/src/mocks/handlers.ts              MSW handlers for the new endpoints
MODIFY  apps/pwa/CHANGELOG.unreleased.md
```

Run one test file with `pnpm -C apps/pwa exec vitest run tests/<file>`. Lint with `pnpm -C apps/pwa lint`. Never run a full `tsc`.

### Task 1: Check the City Help endpoints live (read only)
Contract part done 21 Dec from the box's `/openapi.json`: every path and body below exists except `/api/v1/cameras/options` (#416). List items carry the SLA and assignee fields. Signed-in calls with real data are still open.
**Files:** none (notes go in the PR description)
**Success criteria:** each call below answers with the documented shape, or the mismatch is written down before Task 6.
**Steps:**
1. With the SSH tunnel to the DBKL box up, sign in as a test user who holds each role, and call through the BFF:
   - `GET /api/v1/events?stage=dispatch&limit=5`
   - `GET /api/v1/events?stage=review&limit=5`
   - `GET /api/v1/events?stage=handling&sort=sla&limit=5`
   - `GET /api/v1/departments`
   - `GET /api/v1/events/{id}/snapshot` on a ticket with a camera
2. Record whether list items carry `sla_deadline`, `sla_breached`, `sla_stage` and `assigned_to`.
3. Do not call any POST.

### Task 2: Material theme and fonts
**Files:** apps/pwa/index.html, apps/pwa/src/main.tsx, apps/pwa/src/styles.css, apps/pwa/tests/ui-styles.test.ts
**Success criteria:** `tests/ui-styles.test.ts` passes with new assertions: `--font-material` starts with `'Manrope','Roboto'`, and no `Barlow` is left in styles.css.
**Steps:**
1. Write the test `ui-styles: uses Roboto text and Manrope digits`.
2. Run it and confirm it fails: Barlow is still present.
3. Implement:
   - Add `<link>`s for Roboto 400/500/700 and `Manrope:wght@400..700&text=0123456789` to index.html.
   - In styles.css:
     - `@font-face` with `unicode-range: U+30-39`;
     - `--font-sans` and `--font-material` set to `'Manrope','Roboto',system-ui,sans-serif`;
     - `.num { font-weight: 600; font-variant-numeric: tabular-nums }`.
   - `App theme="material"` in main.tsx.
4. Run it and confirm it passes.
5. `git commit -m "feat(pwa): Material theme with Roboto text and Manrope digits"`

### Task 3: Remove attendance
**Files:** apps/pwa/src/routes/profile.tsx, apps/pwa/src/lib/help-api.ts, apps/pwa/src/i18n/en.ts, apps/pwa/src/i18n/ms.ts, apps/pwa/tests/i18n.test.ts
**Success criteria:**
- `grep -ri "attendance\|clockIn\|clock_in" apps/pwa/src` finds nothing.
- `tests/i18n.test.ts` passes.
**Steps:**
1. Write the test `i18n: has no attendance keys`.
2. Confirm it fails.
3. Delete `AttendanceCard`, its use in `ProfilePage`, `getAttendanceToday`, `clockIn`, `clockOut`, `AttendanceToday`, and the `profile.attendance` and `att.*` keys in both languages.
4. Confirm it passes.
5. `git commit -m "feat(pwa): remove attendance from Profile"`

### Task 4: Dock with auto-hide
**Files:** apps/pwa/src/lib/dock-scroll.ts, apps/pwa/tests/dock-scroll.test.ts, apps/pwa/src/routes/__root.tsx, apps/pwa/src/styles.css, apps/pwa/src/i18n/en.ts, apps/pwa/src/i18n/ms.ts
**Success criteria:** `tests/dock-scroll.test.ts` passes for:
- hides after scrolling down more than 8 px past 64 px;
- shows on any scroll up of 8 px;
- always shows at the top.
**Steps:**
1. Write the test `dockHidden: hides on scroll down, shows on scroll up and at the top`.
2. Confirm it fails: the module is missing.
3. Implement `export function dockHidden(prevY: number, y: number, hidden: boolean): boolean`.
4. Wire it in `RootLayout`:
   - `onScroll` on `mainRef`, with the `dock-hidden` class on the Tabbar.
   - Slots: Work (`/tickets`), Map (`/map`), the centre `dock-plus` button only when `canCreateTickets(roles)`, Alerts and Profile.
   - Reduced motion turns the transition off.
5. Confirm it passes.
6. `git commit -m "feat(pwa): five-slot dock that hides on scroll"`

### Task 5: API calls for roles
**Files:** apps/pwa/src/lib/help-api.ts, apps/pwa/tests/help-api-roles.test.ts, apps/pwa/src/mocks/handlers.ts
**Success criteria:** `tests/help-api-roles.test.ts` passes:
- `listTicketsQuery({ stage: 'review', sort: 'sla' })` gives `stage=review&sort=sla&limit=25&offset=0`.
- The request builders send the paths and bodies shown in step 3.
**Steps:**
1. Write the test `help-api: builds role requests`.
2. Confirm it fails.
3. Implement:
   - `ListTicketsParams.stage?: 'intake' | 'dispatch' | 'handling' | 'review'`, `sort?: 'created' | 'sla'`, `open?: boolean`, `sla_stage?: string` and `bbox?: string` (`west,south,east,north`).
   - On `TicketListItem`: `sla_deadline`, `sla_breached`, `sla_stage`, `assigned_to`.
   - `reviewTicket(uid, decision: 'approve' | 'reject', comments?)` → `POST /api/v1/events/{uid}/review`.
   - `nudgeTicket(uid, comments)` → `POST /api/v1/supervisions` with `{ ticket_uid, comments }`.
   - `assignDepartment(uid, departmentId, comment?)` → `POST /api/v1/events/{uid}/actions/assign_department` with `{ comment, fields: { department_id } }`.
   - `listDepartments()` → `GET /api/v1/departments`.
   - `getSnapshot(id)` → `GET /api/v1/events/{id}/snapshot`.
   - `dedupCheck(lat, lng, incidentTypeCode)` → `POST /api/v1/events/dedup-check`.
   - `listCameraOptions()` → `GET /api/v1/cameras/options`, giving `null` on 404.
   - Matching MSW handlers.
4. Confirm it passes.
5. `git commit -m "feat(pwa): City Help calls for review, nudge, assign, snapshot, duplicate check and cameras"`

### Task 6: Role inboxes
**Files:** apps/pwa/src/lib/work-inbox.ts, apps/pwa/tests/work-inbox.test.ts
**Success criteria:** `tests/work-inbox.test.ts` passes:
- `inboxRoles(['reviewer','dispatch_officer'])` gives `['dispatcher','reviewer']` (fixed order: engineer, dispatcher, reviewer, supervisor, operator).
- An unknown role gives `['engineer']` only when `handling_staff` is present, otherwise `[]`.
- Each chip's query is as in the inbox list in step 3.
**Steps:**
1. Write the test `work-inbox: orders roles and builds each chip's query`.
2. Confirm it fails.
3. Implement:
   - `INBOXES: Record<InboxRole, { titleKey; labelKey; chips: { id; labelKey; params: ListTicketsParams; keep?: (t: TicketListItem) => boolean }[] }>`.
   - The inboxes and their chips:
     - Engineer: New (`state: 'dispatch'`), In Progress, Done, all with `assignee: 'me'` except New. This keeps today's `resolveDefaultView` latch.
     - Operator: Open (`stage: 'intake'`), Closed (`status: ['CLOSED']`).
     - Dispatcher: To Assign (`stage: 'dispatch'`), Assigned (`stage: 'handling'`).
     - Reviewer: To Review (`stage: 'review'`), Closed.
     - Supervisor (server filters, confirmed in the DBKL box's OpenAPI on 21 Dec):
       - Overdue: `open: true, sla_stage: 'breached', sort: 'sla'`;
       - Due Soon: `open: true, sla_stage: 'near', sort: 'sla'`;
       - All Open: `open: true`.
   - `inboxRoles(roles: readonly string[] | undefined): InboxRole[]`.
4. Confirm it passes.
5. `git commit -m "feat(pwa): role inboxes for the Work tab"`

### Task 7: Time range
**Files:** apps/pwa/src/lib/time-range.ts, apps/pwa/tests/time-range.test.ts
**Success criteria:** `tests/time-range.test.ts` passes:
- Today includes 00:00 Kuala Lumpur time and excludes 23:59 the day before.
- Backlog = open and created before today. Closed tickets and tickets created today are excluded.
- Last 7 Days and Last 30 Days.
- A missing `created_at` passes only All Time.
**Steps:**
1. Write the test `time-range: today, backlog, 7 and 30 days in Kuala Lumpur time`.
2. Confirm it fails.
3. Implement `TIME_RANGES` and `inRange(t: TicketListItem, range: TimeRange, now: Date): boolean`, with the start of day taken in `Asia/Kuala_Lumpur`.
4. Confirm it passes.
5. `git commit -m "feat(pwa): time range filter with Backlog"`

### Task 8: Work screen
**Files:** apps/pwa/src/routes/tickets.tsx, apps/pwa/src/styles.css, apps/pwa/src/i18n/en.ts, apps/pwa/src/i18n/ms.ts
**Success criteria:**
- `tests/filters-nav-errors.test.ts`, `tests/default-view.test.ts` and `tests/tickets-query.test.ts` still pass.
- Lint is clean.
- The user checks the screen on the phone.
**Steps:**
1. Rebuild `TicketsPage` from the mock's `WorkScreen`:
   - Navbar title: the inbox title, or "Work" with the subtitle "Working as …" when there are several roles.
   - Segmented role switch at the top only when `inboxRoles(roles).length > 1`, keyed so the chip state resets on a switch.
   - Time chip first, opening an Actions sheet with `TIME_RANGES`, then the inbox chips with counts and no icons.
   - Rows: title, place, status chip, SLA text, assignee for non-engineers, ticket number in `.num`.
   - Search in the navbar.
2. Keep the existing loading, error, empty and offline states, and test ids.
3. `git commit -m "feat(pwa): Work tab by role with role switch and time range"`

### Task 9: Main action per role
**Files:** apps/pwa/src/lib/role-actions.ts, apps/pwa/tests/role-actions.test.ts
**Success criteria:** `tests/role-actions.test.ts` passes:
- Engineer: the existing `actionButtons(available_actions)`.
- Dispatcher in stage dispatch: Assign. In handling: Reassign.
- Reviewer in review: Send Back and Approve.
- Supervisor on an open ticket with an assignee: Nudge.
- Operator: none.
**Steps:**
1. Write the test `role-actions: one main action per role`.
2. Confirm it fails.
3. Implement `mainActions(role: InboxRole, t: TicketDetail): RoleAction[]`.
4. Confirm it passes.
5. `git commit -m "feat(pwa): ticket actions by role"`

### Task 10: Ticket screen actions and sheets
**Files:** apps/pwa/src/routes/ticket.$id.tsx, apps/pwa/src/i18n/en.ts, apps/pwa/src/i18n/ms.ts
**Success criteria:**
- `tests/ticket-actions.test.ts`, `tests/ticket-locked.test.ts` and `tests/live-ticket.test.ts` still pass.
- Lint is clean.
**Steps:**
1. The bottom bar comes from `mainActions` for the active inbox role, passed in the search params `?as=`.
2. Assign sheet: departments from `listDepartments()`, then `assignDepartment`.
3. Review: Approve, or Send Back with a required comment, then `reviewTicket`.
4. Nudge: three preset messages plus free text, then `nudgeTicket`.
5. Every call goes through the existing error and toast handling. Engineer actions keep the offline queue. The other roles need a connection, and say so when offline.
6. `git commit -m "feat(pwa): assign, review and nudge from the ticket screen"`

### Task 11: Camera snapshot card
**Files:** apps/pwa/src/routes/camera-snapshot.tsx, apps/pwa/src/routes/ticket.$id.tsx
**Success criteria:**
- The card shows only when `camera_id` is set.
- Refresh refetches.
- A failed call shows the offline state with Try Again.
- Lint is clean.
**Steps:**
1. Port `CameraCard` from the mock. Use `useQuery(['snapshot', id], () => getSnapshot(id), { staleTime: 60_000 })`.
2. No live video.
3. `git commit -m "feat(pwa): camera snapshot on the ticket screen"`

### Task 12: Map tab
**Files:** apps/pwa/package.json, apps/pwa/src/routes/map.tsx, apps/pwa/src/main.tsx, apps/pwa/src/styles.css
**Success criteria:**
- `tests/build-config.test.ts` passes.
- The main bundle does not contain maplibre: check `dist/assets` after `vite build`, where maplibre must be in a separate chunk.
- Lint is clean.
**Steps:**
1. `pnpm -C apps/pwa add maplibre-gl`.
2. `MapPage` loads with `lazy(() => import('./map'))` on the `/map` route.
3. The map uses the style `https://tiles.openfreemap.org/styles/dark`.
4. Pins are the active inbox's tickets with `lat`/`lng`, coloured by status, plus the user's position.
5. Tapping a pin opens a card with Open Ticket and Directions (a `geo:` link).
6. `git commit -m "feat(pwa): Map tab with ticket pins"`

### Task 13: Coordinates to 4 decimal places
**Files:** apps/pwa/src/lib/coords.ts, apps/pwa/tests/coords.test.ts, apps/pwa/src/routes/create-ticket.tsx
**Success criteria:** `tests/coords.test.ts` passes: `formatCoords(3.148732, 101.705911)` gives `3.1487, 101.7059`.
**Steps:**
1. Write the test.
2. Confirm it fails.
3. Implement.
4. Replace the `toFixed(6)` in create-ticket.tsx. This changes the display only; the ticket still sends full precision.
5. `git commit -m "feat(pwa): show coordinates to 4 decimal places"`

### Task 14: Duplicate check on Report
**Files:** apps/pwa/src/routes/create-ticket.tsx, apps/pwa/src/i18n/en.ts, apps/pwa/src/i18n/ms.ts
**Success criteria:**
- With a type and a location chosen, a match within 50 m shows "Already Reported Nearby: {title}, {distance} m away" with View.
- No match, or a failed check, shows nothing and does not block Submit.
- Lint is clean.
**Steps:**
1. Call `dedupCheck` when the type or the location changes, debounced by 500 ms.
2. `git commit -m "feat(pwa): warn about a nearby duplicate before reporting"`

### Task 15: CCTV picker on Report
**Files:** apps/pwa/src/routes/camera-picker.tsx, apps/pwa/src/routes/create-ticket.tsx, apps/pwa/src/lib/help-api.ts (`CreateTicketBody.camera_id`)
**Success criteria:**
- With `listCameraOptions()` returning `null`, the CCTV row is hidden.
- With a list, picking a camera sets the location card to the camera, and the create body carries `camera_id`. X goes back to GPS.
- Lint is clean.
**Steps:**
1. Port `CameraPicker` from the mock: search, nearest first by distance from the GPS fix, offline marked.
2. `git commit -m "feat(pwa): pick a CCTV to fill the report location"`

### Task 16: Verify and changelog
**Files:** apps/pwa/CHANGELOG.unreleased.md
**Success criteria:**
- Full `pnpm -C apps/pwa test` and lint pass.
- `/frontend-verify` passes on the test site.
- The user has checked each role on the phone.
**Steps:**
1. Add one changelog line per user-visible change.
2. Run verification, then `frontend-verify https://mobile-test.saifulkadir.com --src apps/pwa/src`.
3. `git commit -m "docs(pwa): changelog for the Material redesign"`

### Out of scope
- "My Reports" by creator: needs a City Help filter.
- Server date filter: tapway/city-help-2.0#398.
- Live video.
- Attendance.
- Password change: on hold.

## Acceptance criteria
- Each of the five roles lands on its own Work inbox
- A user with several roles gets the role switch at the top of Work
- The + in the dock shows only for Operators (intake permission)
- No attendance anywhere in the app
- Text in Roboto, every digit in Manrope

## Test plan
- Unit tests for role inboxes, time range, role actions, dock hiding and coordinates
- Lint clean
- frontend-verify on the test site
- The user checks each role on the phone
