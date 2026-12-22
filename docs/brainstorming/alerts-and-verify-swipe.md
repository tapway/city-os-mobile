---
status: proposed
---

# Alerts that are not noise, and operator swipe-to-verify

Intent (confirmed 22 Dec 2026): `projects/city-os-mobile/city-os-mobile-intent-alerts-and-verify-swipe.md` in the work folder. In short:

- Alerts: per-officer read state; opening a ticket clears its alerts; swipe left read, right unread; Today and Earlier; action alerts first; the badge counts unread action alerts only; City Help sends web push for action alerts.
- Operator: in the Verify stage, swipe right sends the ticket for dispatch, swipe left voids it as a false positive, with 5 s Undo; AI rows show the detection image.

## Platform context

UNKNOWN (not retrieved: platform pack unavailable; no `codemax` CLI or `TAPWAY_SPECS_DIR` on this machine).

Checked directly in the code instead:

- City Help `app/api/notifications.py` (staging): list, `PATCH /{id}/read`, `POST /read-all`. Role and department rows are a shared inbox; read-all skips them on purpose (`with_roles=False`).
- City Help on DBKL (`/openapi.json`, 22 Dec): no `/api/v1/push/*` routes. The phone's subscribe code calls routes that do not exist yet.
- City Help `app/core/notification_texts.py`: 9 kinds. Action: `approval_requested`, `sla_breached`, `supervision_requested`, `assigned`, `unrouted`. Outcome: `approval_approved`, `approval_rejected`, `approval_closed`, `supervision_responded`.
- City Help `app/core/workflow_definitions.py`: at `intake`, Submit for Dispatch (`submit`) and Void (`void`) both need the intake permission. `void` takes an optional `reason`. `submit` is a handoff that cannot be undone; `void` can be undone with `restore`.
- Ticket list rows (`TicketResponse`) carry `image_urls` and `work_stage` (`verify`, `false_positive`, ...).

## Confusion

- Whether DBKL AI tickets always fill `image_urls` (the detection frame). Not checked on live data.
- Whether City Help knows which users hold a role. Push to a role needs either that list or subscriptions tagged with the officer's roles.
- Swiping right "confirms": City Help has two intake actions, `confirm` (2nd-level check, moves to `confirmed`) and `submit` (straight to dispatch). The intent says "send on for dispatch", so this doc uses `submit`.

## Decision 1: where per-officer read state lives

### Option: On the phone
Keep a set of read alert ids per username in localStorage. The badge and dots use it and ignore City Help's shared `read_at` for team rows. Alerts addressed to the officer by name are also marked read on City Help, so the web bell agrees.
- Platform fit: no City Help change; uses the existing list endpoint.
- Pros: small, ships with the app, works offline.
- Cons: does not follow the officer to another phone; clearing app data brings old alerts back as unread (bounded by the latest 50).
- Complexity: Low.
- Grounding: UNKNOWN (not retrieved: platform pack unavailable)

### Option: On City Help, per user
A new `notification_reads (notification_id, username)` table; list returns `read_at` per caller; read-all covers team rows for the caller only.
- Platform fit: City Help owns notifications, so this is the cleanest place.
- Pros: same state on every phone and the web bell.
- Cons: City Help migration and API change; waits on the City Help release cycle.
- Complexity: Medium.
- Grounding: UNKNOWN (not retrieved: platform pack unavailable)

### Option: Phone now, City Help later
Build the phone store behind one small module (`alert-reads.ts`) so it can switch to the server field when City Help has it.
- Pros: officers get relief now; no throwaway work beyond the module.
- Cons: two steps.
- Complexity: Low now, Medium later.
- Grounding: UNKNOWN (not retrieved: platform pack unavailable)

**Pick: On the phone**, as the user chose in the interview, kept in one module so a later City Help field can replace it.

## Decision 2: phone notifications

### Option: City Help sends web push
City Help gets `push_subscriptions` (endpoint, keys, username, roles and department at subscribe time) and the three routes the phone already calls (`GET /push/public-key`, `POST` and `DELETE /push/subscriptions`, `POST /push/subscriptions/refresh`). The `notify` outbox handler sends a push for action kinds, using `pywebpush` and VAPID keys from settings. Role and department rows go to subscriptions whose stored roles or department match.
- Platform fit: City Help owns the notification event; the phone only subscribes.
- Pros: works with the app closed; one sender; the phone code already exists.
- Cons: City Help change and DBKL keys; stored roles go stale until the phone refreshes its subscription (the app already calls refresh after sign-in).
- Complexity: Medium.
- Grounding: UNKNOWN (not retrieved: platform pack unavailable)

### Option: The mobile server (BFF) sends push
- Rejected by the user in the interview: it must poll City Help for every signed-in officer, and stops when their session ends.
- Grounding: UNKNOWN (not retrieved: platform pack unavailable)

### Option: No push in this round
- Kept as the fallback if the City Help issue is not taken up before the release.
- Grounding: UNKNOWN (not retrieved: platform pack unavailable)

**Pick: City Help sends web push**, as one issue in tapway/city-help-2.0. The phone side needs only: push only for action kinds (City Help filters), and opening a notification clears that ticket's alerts.

## Decision 3: swipe on rows

### Option: Own small swipe hook
A `useSwipe` hook on pointer events (about 60 lines, like `usePullToRefresh`), with the thresholds in a pure function under test. Rows translate with CSS, and the action shows behind the row.
- Pros: no new dependency; matches the existing pull-to-refresh code; easy to stop swipes during vertical scroll.
- Cons: we own the edge cases (scroll versus swipe, iOS back gesture at the screen edge).
- Complexity: Low to Medium.
- Grounding: UNKNOWN (not retrieved: platform pack unavailable)

### Option: `react-swipeable` (MIT, 7.0.2, no dependencies, about 1.3 M downloads a week)
Gives swipe events; we still draw the row and the action behind it.
- Pros: tested gesture detection.
- Cons: a dependency for the easy half of the job.
- Complexity: Low to Medium.
- Grounding: UNKNOWN (not retrieved: platform pack unavailable)

### Option: `@use-gesture/react` (MIT, 10.3.1, about 10 M downloads a week)
A full drag handler with velocity and axis lock.
- Pros: handles scroll and swipe conflicts well.
- Cons: larger than needed.
- Complexity: Low to Medium.
- Grounding: UNKNOWN (not retrieved: platform pack unavailable)

(`react-swipeable-list`, about 18 k downloads a week, was left out: little use, and its row styling would fight Konsta.)

**Pick: own small hook.** If vertical-scroll conflicts show up on the phone, swap the detection for `react-swipeable` without changing the rows.

## Decision 4: the 5 s Undo for verify swipes

### Option: Hold on the phone, then send
The row hides and a bar shows "Sent for Dispatch · Undo" or "Voided · Undo". After 5 s the app calls the action; Undo cancels the timer. Leaving the screen sends at once. A failure brings the row back with the error.
- Pros: works for `submit`, which City Help cannot undo.
- Cons: if the app is killed within the 5 s, nothing is sent (the ticket stays in Verify, which is safe).
- Complexity: Low.
- Grounding: UNKNOWN (not retrieved: platform pack unavailable)

### Option: Send at once, undo on the server
- Rejected: `submit` hands the ticket to another team and has no undo.
- Grounding: UNKNOWN (not retrieved: platform pack unavailable)

**Pick: hold on the phone, then send.** Online only: a swipe while offline is refused with a note, because the verify queue changes fast and a queued void could hit a ticket someone else already handled.

## Recommendation

1. Phone app (city-os-mobile, one issue, one PR after #37):
   - alert read store
   - Today and Earlier with action alerts first
   - action-only badge
   - opening a ticket clears its alerts
   - swipe read and unread
   - operator verify swipe with Undo and the detection image
2. City Help (tapway/city-help-2.0, one issue): web push for action alerts, with VAPID keys on DBKL.

Assumptions that would change this:

- If AI tickets do not carry `image_urls` on DBKL, the row falls back to the per-ticket snapshot. That costs one request per visible row, so it would be lazy-loaded.
- If the user wants "confirm (2nd-level)" rather than "send for dispatch", the right swipe calls `confirm`.
