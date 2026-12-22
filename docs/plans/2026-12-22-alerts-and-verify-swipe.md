---
issue: 39
---

# Alerts that are not noise, and operator swipe-to-verify

**Goal:** The Alerts badge and list show what is new to each officer, and Operators clear the AI Verify queue by swiping.
**Decision:** [accepted brainstorm](../brainstorming/alerts-and-verify-swipe.md)
**Tech stack:** React 19 + TypeScript, Konsta UI 5.6 (Material), TanStack Router and Query, Vitest, Playwright
**Related skills needed:** tdd, e2e-playwright, frontend-verify
**Estimated tasks:** 11
**Branch:** `feat/alerts-verify-swipe` (cut from `feat/material-redesign`, PR #37; open the PR after #37 merges)
**Out of scope:** Phone push notifications. City Help removed Web Push on 24 Nov (tapway/city-help-2.0#307); it comes back through a separate City Help issue (see the last section).
**Docs routing:** repo docs only; CodeMAX not checked for this repo, no wiki pages.

**Assumptions:**
- City Help keeps its notification API as on DBKL 22 Dec: `GET /api/v1/notifications?limit=50`, `PATCH /{id}/read`, `POST /read-all`. If City Help adds per-user read state later, only `alert-reads.ts` changes.
- Ticket list rows on DBKL carry `work_stage` and `image_urls` (both in City Help's `TicketResponse` schema). Not yet seen on live AI tickets; Task 9 falls back to no image when `image_urls` is empty.
- City Help intake actions `confirm` and `void` are open to the Operator (intake permission, `workflow_definitions.py`). `void` takes an optional `reason` in `fields.reason` (City Help `app/core/actions.py`); we send `"False positive"` there.
- Phone push is out of this plan: City Help removed Web Push on 24 Nov (tapway/city-help-2.0#307). It comes back through a separate City Help issue; see the end of this plan.

**Simpler alternative considered:** Hide team alerts from the badge entirely, and count only alerts addressed to the officer by name. It needs no read store at all, but the user chose per-officer read state for team alerts in the interview, so team alerts must still count until each officer has seen them. The read store is one small module (a set of ids in localStorage), which is the simplest way to keep that choice.

**File map:**
- Create: `apps/pwa/src/lib/alert-kinds.ts`
- Create: `apps/pwa/tests/alert-kinds.test.ts`
- Create: `apps/pwa/src/lib/alert-reads.ts`
- Create: `apps/pwa/tests/alert-reads.test.ts`
- Modify: `apps/pwa/src/hooks/useUnreadAlerts.ts`
- Modify: `apps/pwa/src/routes/notifications.tsx`
- Modify: `apps/pwa/src/routes/ticket.$id.tsx`
- Create: `apps/pwa/src/lib/swipe.ts`
- Create: `apps/pwa/tests/swipe.test.ts`
- Create: `apps/pwa/src/routes/swipe-row.tsx`
- Create: `apps/pwa/src/routes/alert-list.tsx`
- Create: `apps/pwa/src/routes/verify-row.tsx`
- Create: `apps/pwa/tests/notifications-page.test.ts`
- Create: `apps/pwa/tests/verify-row.test.ts`
- Modify: `apps/pwa/e2e/notifications.spec.ts`
- Create: `apps/pwa/src/lib/pending-verify.ts`
- Create: `apps/pwa/tests/pending-verify.test.ts`
- Modify: `apps/pwa/src/lib/help-api.ts`
- Modify: `apps/pwa/src/routes/tickets.tsx`
- Modify: `apps/pwa/src/i18n/en.ts`
- Modify: `apps/pwa/src/i18n/ms.ts`
- Modify: `apps/pwa/src/styles.css`
- Create: `apps/pwa/e2e/alerts-and-verify.spec.ts`
- Modify: `apps/pwa/CHANGELOG.unreleased.md`

## Tasks

### Task 1: Alert kinds and sections
**Files:** `src/lib/alert-kinds.ts`, `tests/alert-kinds.test.ts`
**Success criteria:** `alert-kinds.test.ts` passes.
**Steps:**
1. Write tests:
   - `isActionAlert_actionKinds_true` covers `approval_requested`, `sla_breached`, `supervision_requested`, `assigned`, `unrouted`.
   - `isActionAlert_outcomeKinds_false` covers `approval_approved`, `approval_rejected`, `approval_closed`, `supervision_responded`, and an unknown kind.
   - `alertSections_splitsTodayAndEarlier_byLocalDate`.
   - `alertSections_putsActionFirst_thenNewestFirst`.
   - `alertSections_dropsEmptySection`.
2. Run them; they fail on the missing module.
3. Implement:
   - `export const ACTION_KINDS: ReadonlySet<string>`.
   - `export function isActionAlert(kind: string): boolean`.
   - `export function alertSections(items: NotificationItem[], now: Date): { key: 'today' | 'earlier'; items: NotificationItem[] }[]`. Today is the same local calendar date as `now`; a null `created_at` goes to Earlier.
4. Run them; they pass.
5. `git commit -m "feat(pwa): alert kinds and Today/Earlier sections"`

### Task 2: Per-officer read store
**Files:** `src/lib/alert-reads.ts`, `tests/alert-reads.test.ts`
**Success criteria:** `alert-reads.test.ts` passes.
**Steps:**
1. Write tests:
   - `isRead_newAlert_false`.
   - `markRead_thenIsRead_true`.
   - `markUnread_afterRead_false`.
   - `markTicketRead_marksEveryAlertOfThatTicket`.
   - `store_isPerUsername` (reads by `alice` do not show for `bob`).
   - `store_keepsNewest500Ids`.
   - `corruptStorage_readsAsEmpty`.
2. Run them; they fail.
3. Implement with an injectable `Storage`:
   - Key `cityos.alerts.read.<lower-cased username>`, holding a JSON array of notification ids, capped at 500 (newest kept).
   - Functions `isRead(user, item)`, `markRead(user, ids)`, `markUnread(user, ids)`, `markTicketRead(user, items, ticketUid)` and `unreadActionCount(user, items)`.
   - City Help's `read_at` is ignored for counting, so a colleague's read never clears your alert.
4. Run them; they pass.
5. `git commit -m "feat(pwa): per-officer alert read store"`

### Task 3: Badge counts unread action alerts
**Files:** `src/hooks/useUnreadAlerts.ts`
**Success criteria:** the existing hook tests still pass, plus a new test in `tests/alert-reads.test.ts`: `unreadActionCount_ignoresOutcomeAndReadAlerts`.
**Steps:**
1. Write the test above.
2. Run it; it fails until Task 2's function covers outcome kinds.
3. In `useUnreadAlerts`, fetch `listNotifications({ limit: 50 })` instead of `limit: 1`. Set `unread` from `unreadActionCount(getSessionUser()?.username, page.items)`, not `page.unread_count`.
4. Run the tests; they pass.
5. `git commit -m "feat(pwa): alerts badge counts your unread action alerts"`

### Task 4: Alerts page with sections, local read state and Mark All as Read
**Files:** `src/routes/notifications.tsx`, `src/i18n/en.ts`, `src/i18n/ms.ts`
**Success criteria:**
- `tests/notifications-page.test.ts` passes. It is a new renderToStaticMarkup test of a presentational `AlertList({ sections, isRead })`.
- The list shows `alerts-section-today` and `alerts-section-earlier` headings, and an action alert row carries `data-action="true"` and a "Needs Action" label.
**Steps:**
1. Write tests:
   - `alertList_rendersTodayThenEarlier`.
   - `alertList_marksActionRows`.
   - `alertList_unreadDotFollowsLocalStore`.
2. Run them; they fail.
3. Implement:
   - Split the row markup out into `AlertList`.
   - Opening an alert calls `markRead(user, [id])`. Also call `markRead` on City Help (the existing `markRead(id)` API) when `recipient` is the officer by name, so the web bell agrees. If City Help does not return the recipient type, call it for every row, as today.
   - Mark All as Read calls `markRead(user, allIds)` and City Help `markAllRead()`, then `notifyAlertsChanged()`.
   - New keys: `alerts.today` ("Today" / "Hari Ini"), `alerts.earlier` ("Earlier" / "Sebelum Ini") and `alerts.needsAction` ("Needs Action" / "Perlu Tindakan").
4. Run the tests; they pass.
5. `git commit -m "feat(pwa): Alerts in Today and Earlier, action first, read per officer"`

### Task 5: Opening a ticket clears its alerts
**Files:** `src/routes/ticket.$id.tsx`
**Success criteria:** a new test in `tests/alert-reads.test.ts`, `markTicketRead_fromTicketPage_clearsBadgeCount`, passes. On the phone, opening a ticket from Work drops the badge by that ticket's alerts.
**Steps:**
1. Write the test: `unreadActionCount` before and after `markTicketRead`.
2. Run it; it fails if `markTicketRead` skips ids.
3. In `TicketDetailPage`, once `detail` loads, read the cached alerts from the `['alerts']` query, call `markTicketRead(user, items, detail.ticket_uid)`, then `notifyAlertsChanged()`. If no cache exists, fetch `listNotifications({ limit: 50 })` once.
4. Run the tests; they pass.
5. `git commit -m "feat(pwa): opening a ticket clears its alerts"`

### Task 6: Swipe gesture
**Files:** `src/lib/swipe.ts`, `tests/swipe.test.ts`, `src/routes/swipe-row.tsx`, `src/styles.css`
**Success criteria:** `swipe.test.ts` passes.
**Steps:**
1. Write tests for `swipeOutcome({ dx, dy, width })`:
   - `mostlyVertical_none`: when `|dy| > |dx|`, return `'none'`.
   - `shortDrag_none`: under 30% of the width.
   - `leftPastThreshold_left`.
   - `rightPastThreshold_right`.
   - `startsAtScreenEdge_none`: a start x under 16 px is left to the phone's back gesture.
2. Run them; they fail.
3. Implement:
   - `swipeOutcome` in `swipe.ts`.
   - `SwipeRow({ left, right, onSwipe, disabled, children })` in `swipe-row.tsx`. It uses pointer events and translates the row with CSS. Behind the row it shows the action colour and label for the side being swiped (`left` and `right` are `{ label, tone: 'ok' | 'bad' | 'neutral' }`). It calls `onSwipe('left' | 'right')` on release past the threshold, and otherwise springs back.
   - Respects reduced motion.
   - CSS `.swipe-row`, `.swipe-under-ok`, `.swipe-under-bad` and `.swipe-under-neutral`.
4. Run the tests; they pass.
5. `git commit -m "feat(pwa): swipe gesture for list rows"`

### Task 7: Swipe alerts read and unread
**Files:** `src/routes/notifications.tsx`, `src/i18n/en.ts`, `src/i18n/ms.ts`
**Success criteria:** the `AlertList` test `alertRow_isWrappedInSwipeRow` passes. On the phone, swiping left clears the dot and lowers the badge; swiping right brings the dot back.
**Steps:**
1. Write the test.
2. Run it; it fails.
3. Wrap each row in `SwipeRow` with `left = { label: t('alerts.swipeRead'), tone: 'neutral' }` and `right = { label: t('alerts.swipeUnread'), tone: 'neutral' }`. On a swipe, call `markRead` or `markUnread`, then `notifyAlertsChanged()`. New keys: `alerts.swipeRead` ("Read" / "Dibaca") and `alerts.swipeUnread` ("Unread" / "Belum Dibaca").
4. Run the tests; they pass.
5. `git commit -m "feat(pwa): swipe alerts read or unread"`

### Task 8: Hold-then-send controller for verify swipes
**Files:** `src/lib/pending-verify.ts`, `tests/pending-verify.test.ts`, `src/lib/help-api.ts`
**Success criteria:** `pending-verify.test.ts` passes.
**Steps:**
1. Write tests with fake timers and an injected `send(uid, action)`:
   - `swipe_sendsAfter5s`.
   - `undoWithin5s_neverSends`.
   - `flush_sendsAllPendingNow` (used when leaving the screen).
   - `sendFailure_reportsUidAndError_andRowReturns`.
   - `secondSwipeOnSameTicket_ignored`.
2. Run them; they fail.
3. Implement `createPendingVerify({ send, delayMs = 5000, onDone, onError })` returning `{ add(uid, action: 'confirm' | 'void'), undo(uid), flush(), pending(): string[] }`.
   - In `help-api.ts` add `verifyTicket(uid, action)`. It posts `confirm` with an empty body, or `void` with `{ fields: { reason: 'False positive' } }`.
   - Add `work_stage?: string | null` and `image_urls?: string[] | null` to `TicketListItem`.
4. Run the tests; they pass.
5. `git commit -m "feat(pwa): hold verify swipes 5 s before sending"`

### Task 9: Operator verify swipe in Work, with the detection image
**Files:** `src/routes/tickets.tsx`, `src/i18n/en.ts`, `src/i18n/ms.ts`, `src/styles.css`
**Success criteria:**
- The new `tests/verify-row.test.ts` passes. It covers a presentational `VerifyRow`:
  - `verifyRow_showsDetectionImage_whenImageUrls`.
  - `verifyRow_noImage_whenEmpty`.
  - `verifyRow_swipeOnlyWhenOnline`.
- `canVerifySwipe(role, ticket)` is true only for `operator` on a ticket with `workflow_state === 'intake'` and source `AI` (City Help's list has no `work_stage`; checked 23 Dec). The verify row keeps the normal row content (shared `ticket-row.tsx`).
**Steps:**
1. Write the tests.
2. Run them; they fail.
3. Implement:
   - **Rows:** in the Operator inbox, wrap Verify rows in `SwipeRow`:
     - `right = { label: t('verify.confirm'), tone: 'ok' }`.
     - `left = { label: t('verify.void'), tone: 'bad' }`.
     - A 56 px thumbnail from `storageUrl(image_urls[0])`, `loading="lazy"`, `alt={t('verify.imageAlt')}`.
   - **Swipe:** a swipe hides the row and calls `pending.add`.
   - **Undo bar:** a Konsta `Toast` shows `t('verify.confirmed')` or `t('verify.voided')` with an Undo button (`data-testid="verify-undo"`).
   - **When the sends finish:** on `onDone`, invalidate the `['tickets']` queries. On `onError`, unhide the row and show `t('verify.failed')`.
   - **Offline:** a swipe snaps back and shows `t('verify.offline')`.
   - **Leaving the screen:** `pending.flush()` runs on unmount.
   - **New keys (English / Malay):**

     | Key | English | Malay |
     |---|---|---|
     | `verify.confirm` | Confirm | Sahkan |
     | `verify.void` | False Positive | Positif Palsu |
     | `verify.confirmed` | Confirmed | Disahkan |
     | `verify.voided` | Marked False Positive | Ditanda Positif Palsu |
     | `verify.undo` | Undo | Batal |
     | `verify.failed` | Not sent. Try again. | Tidak dihantar. Cuba lagi. |
     | `verify.offline` | Connect to verify tickets. | Sambung internet untuk mengesahkan tiket. |
     | `verify.imageAlt` | What the camera detected | Apa yang dikesan kamera |
4. Run the tests; they pass.
5. `git commit -m "feat(pwa): operators swipe to confirm or void AI tickets"`

### Task 10: Browser test with mocked API
**Files:** `e2e/alerts-and-verify.spec.ts`
**Success criteria:** `pnpm exec playwright test e2e/alerts-and-verify.spec.ts` passes in the mobile project.
**Steps:**
1. Write the spec with `page.route` mocks (no live tickets):
   - **Read state:** two team alerts, badge shows 2. Opening one ticket gives 1. Mark All as Read gives 0, and the badge stays 0 after switching to Work and back.
   - **Alert swipe:** swipe left on an alert clears its dot.
   - **Operator confirm:** a Verify row with an image. Swipe right shows Undo, and after 5 s exactly one `POST .../actions/confirm` is sent.
   - **Operator undo:** swipe left, then Undo, and no `void` request is sent.
2. Run it; it fails before Tasks 1 to 9 exist, and passes after.
3. `git commit -m "test(pwa): browser test for alert read state and verify swipes"`

### Task 11: Changelog and checks
**Files:** `apps/pwa/CHANGELOG.unreleased.md`
**Success criteria:** oxlint is clean on the changed files, `pnpm exec vitest run` passes, and `/frontend-verify` runs on the test site with `--login`.
**Steps:**
1. Add one line under a new "Alerts and verify swipe" heading.
2. Run oxlint and vitest. Leave the type check to CI (no full tsc locally).
3. `git commit -m "docs(pwa): changelog for alerts and verify swipe"`

## Acceptance criteria
- The bell badge counts only unread action alerts (approval requested, SLA breached, supervision requested, assigned, unrouted). Outcome alerts never add to it.
- Read state is per officer: reading a team or role alert clears it for that officer only, on that phone.
- Mark All as Read clears the badge, team and role alerts included.
- Opening a ticket marks that ticket's alerts as read.
- The Alerts list is split into Today and Earlier, action alerts first in each.
- Swiping an alert left marks it read; swiping right marks it unread.
- For an Operator in the Verify stage, swipe right confirms the ticket (second-level) and swipe left voids it with the reason "False positive".
- A verify swipe shows Undo for 5 seconds, and nothing is sent to City Help until the 5 seconds pass.
- Verify rows show the detection image, or no image when there is none.
- No swipe actions for other roles or other stages.
- English and Malay labels for every new text.

## Test plan
- Unit tests: alert kinds and Today/Earlier sections.
- Unit tests: read store, per officer, capped at 500 ids.
- Unit tests: swipe threshold and screen-edge guard.
- Unit tests: 5 s hold, Undo, and a failed send.
- Playwright with a mocked API: badge count, Mark All as Read, alert swipe read and unread, confirm swipe, void swipe then Undo.
- oxlint clean on changed files; Vitest and the Playwright spec pass.
- Phone check on the test site, by the user.

## Out of scope: City Help web push (tapway/city-help-2.0)
- **Issue:** one City Help issue, "Bring back Web Push for City OS Mobile action alerts", drafted in `projects/city-os-mobile/` and shown to the user before posting.
- **Background:** City Help removed its Web Push on 24 Nov (#307) because no app called it. City OS Mobile now calls `/api/v1/push/public-key`, `/push/subscriptions` and `/push/subscriptions/refresh`.
- **Scope:** push only for the 5 action kinds, with VAPID keys on DBKL.
- **Earlier design:** `docs/plans/2026-11-02-mobile-web-push-notifications.md`.
- **On the phone:** once push exists, tapping a notification opens the ticket, and Task 5 clears its alerts. No extra app work.
