---
status: accepted
---

# Brainstorming: what each role needs from the app, and the dock

## Problem

The app should be easy for every City Help role that uses it, not only field engineers. Today it serves two roles: handling staff (accept, start, resume, complete, need support, upload evidence) and intake officers (report a new ticket). It has nothing for dispatch, review or supervision. It also still has a clock-in card on Profile, which is not wanted.

Decided by the user (21 Dec 2026):

- All five roles use the phone: handling staff, intake officers, dispatch officers, reviewers, management.
- No attendance anywhere: remove the clock-in card from Profile.
- Field engineers get no centre + (they cannot report; City Help gives `handling_staff` no intake permission).
- Font: Roboto text, Manrope digits.

Done looks like: each role opens the app and its most common job is one tap from the first screen.

## Platform context

UNKNOWN (not retrieved: platform pack unavailable, no `codemax` CLI). Facts below come from City Help `origin/staging` code (`app/core/permissions.py`, `app/api/*`) and this repo; none were tested live.

| Role | Permissions (City Help role bundle) |
|---|---|
| handling_staff | read, handle, note, answer supervision requests |
| intake_officer | read, intake (report), note |
| dispatch_officer | read, dispatch, note |
| reviewer | read, review, note |
| management | read, supervision manage |

City Help already has the endpoints its web app uses for dispatch, review and supervision; the BFF passes any `/api/...` call through. Per-endpoint behaviour from the phone is not checked.

## Confusion

- One person can hold several roles. The design must cope with a mixed token, not assume one role.
- Whether dispatch and review on a phone are real field jobs or occasional ones (approving from a meeting). This changes how much they get.

## Flow per role

**Field engineer (handling staff).** Gets a push alert → opens the ticket → Accept → goes on site → Start (GPS) → works, adds photos → Complete, or Need Support. Needs: My Work list with New first, ticket page with one main action button, camera snapshot on camera tickets, offline queue. Has all of this today.

**Field reporter (intake officer).** Sees a problem → + → photo, location (GPS), type, short note → Send. Needs: the report form, a check for an existing ticket nearby before sending (avoid duplicates), and My Reports to follow up. Has the form today; duplicate check and My Reports are missing.

**Dispatcher.** Alert "new ticket waiting" → opens it → Assign to department or person. Needs: a To Assign list and an Assign sheet. Missing.

**Reviewer.** Alert "work finished" → opens it → sees evidence → Approve, or Send Back with a reason. Needs: a To Review list and Approve / Send Back. Missing.

**Supervisor (management).** Glance at what is overdue or close to due → open one → nudge the officer (supervision request). Needs: an Overdue list sorted by time left, and a Nudge action. Missing.

Common shape: every role has one inbox ("what needs me now"), a ticket page, and one or two actions. Work is the same tab for everyone; only its filter chips and the ticket's action button change with role.

## Option: one Work tab that changes with role, three-tab dock

Work · Alerts · Profile for everyone. The Work tab opens on the role's inbox (engineer: New; dispatcher: To Assign; reviewer: To Review; supervisor: Overdue). Reporters get a floating + above the dock, not in it.

- Pros: smallest; same dock for everyone; follows Material guidance for a main action.
- Cons: no centre + (user asked for one); reporters with no other role see a near-empty Work tab.
- Complexity: Low for the dock; Medium for the role inboxes.
- Grounding: UNKNOWN (not retrieved: platform pack unavailable)

## Option: four tabs with Map, centre + for reporters only

Work · Map · + · Alerts · Profile for reporters; Work · Map · Alerts · Profile for everyone else. Map shows the user's tickets as pins (tickets already carry lat/lng): engineers plan the route, supervisors see where overdue work is, reporters see existing reports nearby before adding one.

- Pros: centre + is centred; Map serves every role; doubles as the duplicate check for reporters.
- Cons: a new screen to build and keep fast on weak phones; map tiles source to confirm.
- Complexity: Medium.
- Grounding: UNKNOWN (not retrieved: platform pack unavailable)

## Option: a tab per role

Separate tabs for each job: My Work, Assign, Review, Overdue, shown only to roles that have them.

- Pros: each job very visible.
- Cons: the dock changes shape per person; a user with three roles gets a crowded dock; more screens to build.
- Complexity: High.
- Grounding: UNKNOWN (not retrieved: platform pack unavailable)

## Recommendation

One Work tab that changes with role (the inbox idea from the first option) with the four-tab dock from the second option. Everyone learns one dock; the role only changes what Work shows first and which action button a ticket offers. The centre + exists only for reporters, so it is never a dead button.

Build order: engineer flow polish (exists) → remove clock-in → reporter + and duplicate check → Map → dispatcher, reviewer, supervisor inboxes and actions (each needs its City Help endpoint checked from the phone first).

Would change the recommendation: if map tiles cannot be served to phones, drop Map and use the first option's dock.
