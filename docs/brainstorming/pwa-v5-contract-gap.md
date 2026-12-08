---
status: proposed
---

# Contract gap: city-os-mobile vs City Help v5 API

Date: 2026-12-08. Step 1 of `pwa-v5-field-lane.md`. Read-only, from code. Nothing was run against a live City Help.

## Sources

- v5 side: `tapway/city-help-2.0`, branch `origin/feat/city-help-v5-ui` at `576cfdff` (1 Dec 2026): `app/api/events.py`, `tickets.py`, `attendance.py`, `event_attachments.py`, `notifications.py`, `supervisions.py`, `app/core/actions.py`, `work_orders.py`, `workflow_definitions.py`, `permissions.py`.
- Mobile side: `repos/city-os-mobile/apps/pwa/src/lib/help-api.ts`, `ticket-actions.ts`, `permissions.ts`.
- `origin/staging` (`f19a7ad5`, 26 Nov) differs from the v5 branch by 103 files under `app/`. Which one the mobile app will deploy against: UNKNOWN (not retrieved: not checked). Re-run this check on the real target before step 3.

## Result

The gap is smaller than feared. v5 keeps a mobile-specific route and the app already follows the server's `available_actions`. What is missing is the review lane, send back, and role names.

## 1. Still compatible (no change needed)

| Mobile call | v5 | Note |
|---|---|---|
| `GET /api/v1/events` (`q`, `status`, `source`, `incident_type`, `lane`, `assignee=me`, `state`, `limit`, `offset`) | Same params exist | |
| `GET /api/v1/events/{uid}` with `available_actions` | Same | v5 returns `action`, `label`, `label_key`, `kind`, `danger`, `confirm`, `inputs`, `primary` |
| `POST /api/v1/events/{uid}/actions/{action}` | Same | Used today for `need_support`, `upload_evidence` |
| `PATCH /api/tickets/{uid}/status` | Kept, documented in code as the "City OS Mobile status write" | Runs through the command service; idempotent on `client_request_id`; logs GPS on start or resume |
| `GET /api/tickets/{uid}/timeline` | Exists (also `/api/v1/events/{uid}/timeline`) | |
| `POST /api/v1/events/{uid}/attachments/register` | Same | |
| `GET /api/v1/notifications`, `PATCH .../{id}/read`, `POST .../read-all` | Same | |
| `/api/v1/attendance/clock-in`, `clock-out`, `today` | Same | |
| `GET /api/incident-types` | Same | |
| `POST /api/tickets` (create) | Exists as the legacy create | Whether fields match: UNKNOWN (not retrieved: v5 `TicketCreate` model not read) |

## 2. Gaps

| Gap | What | Evidence | Needed for | Size |
|---|---|---|---|---|
| Field actions only | Mobile shows only 6 field actions; everything else is "never shown" | `ORDER` in `ticket-actions.ts`: accept, start, resume, complete, need_support, upload_evidence | SV review lane, send back | Medium |
| Send back | **Send back is missing.** v5 has the work-order step `return` (reason required) and the review action `review_reject` (comment required, goes back to `in_progress`) | `actions.py` `STEP_LABELS`, `FSM_INPUTS`; `workflow_definitions.py` | Technician returns to the coordinator; SV sends back | Small to medium |
| Supervisor review actions | **SV verification actions missing:** `verify`, `review_approve`, `review_reject`, `approve`, `reject`, plus `approve_request` and `reject_request` for extension or lock requests (need `request_kind` and `request_id`) | `workflow_definitions.py`, `actions.py` | SV approvals | Medium |
| GPS on other actions | **GPS on actions other than start or resume.** Only `PATCH /api/tickets/{uid}/status` takes `lat` and `lng`, and it logs only on start or resume. `ActionPayload` is `comment`, `fields`, `attachment_ids`; whether the engine reads GPS from `fields`: UNKNOWN (not retrieved) | `tickets.py` `update_status`; `registry.py` | "GPS fix per action" for return, verify, complete via `/actions` | Needs a backend decision |
| Statuses | **Statuses.** Mobile types six legacy values; v5 drives off `workflow_state`: intake, confirmed, dispatch, accepted, in_progress, waiting_for_support, done, awaiting_evidence, verified, closed, voided (governance domain has its own set) | `help-api.ts` `TicketStatus`; `workflow_definitions.py` | "Whole work order journey with statuses" | Medium |
| List filters | **List filters.** v5 adds `stage` (intake, dispatch, handling, review, triage), `work_orders=mine\|watching`, `sort`, `incident_priority`, `department_code`. Mobile uses `status`, `state`, `assignee=me` only | `events.py` `list_events` | A review queue for SV, "my work orders" for technicians | Small |
| Department scoping | **Department scoping.** Handling staff only see `confirmed` and `dispatch` tickets of their own department, taken from the token claim `department_code`; no claim lists none. Checked 8 Dec in `city-guard` `origin/staging` (`aa4128d`) `deploy/keycloak/realm-export.json`: the `city-os-mobile` client has a `department_code` mapper (user attribute to claim, access token), so the claim is emitted when the user has the attribute. None of the 6 users in the export has it, and no user profile attribute is declared. Whether live users on JB or KL have it: UNKNOWN (not retrieved: live realm not read) | `events.py` docstring; realm export | Technician list not empty | Check live users; add attribute to technician accounts |
| Role names | **Role names.** v5 code uses `help:tickets:intake`, `dispatch`, `handle`, `review`, `note`, `help:supervision:manage`, `help:supervision:respond`, legacy alias `help:tickets:write`. Mobile `permissions.ts` checks only intake roles. City Guard's 7 Dec plan names `help:supervision:decide`, which this branch does not have (the plan marks it `new`) | `permissions.py`; `role-permission-table-2026-12-07.md` | Show or hide screens per role | Small, but needs one agreed name list |
| Coordinator route | **Coordinator `route` action** (handling form: method, handle and notify departments, priority, notes) is coordinator-only and absent from mobile. Technicians do not need it | `actions.py` | Out of scope unless a dispatcher uses the phone | Skip for now |
| Live updates | **Live updates.** v5 has an SSE stream `/api/v1/events/stream`; mobile uses push and the bell only | `events.py` | Optional | Later |
| Supervision requests and approvals | **Supervision requests and approvals** (`/api/v1/supervisions`, `/api/v1/approvals`) not used by mobile | route lists | SV approvals, if "approvals" means these | Decide with step 4 |

## Approach: what this changes in the plan

Grounding: UNKNOWN (not retrieved: platform pack unavailable; no `codemax` CLI or `TAPWAY_SPECS_DIR`). Local evidence: the tables above, read from code on 8 Dec.

- **Evolving in place holds, and server-driven views are mostly already there.** The server decides the action list, so adding verify, review and send back is mostly mapping `available_actions` to buttons and inputs, not a new contract. E (a BFF view layer) is not needed.
- **Step 2 gets a check, not a task:** department scoping. If the `city-os-mobile` client has no `department_code` mapper, technicians see an empty list. This is a City Guard realm change, so it belongs in the City Guard issue.
- **Step 3 (technician):** add `return`, show `workflow_state`, add the `work_orders=mine` filter.
- **Step 4 (SV):** `verify`, `review_approve`, `review_reject`, request approvals, review queue via `stage=review`.
- **Decision needed on GPS on other actions:** GPS for review and return actions. Options: accept no GPS on those actions, or add `lat` and `lng` to the action payload in City Help. This is a City Help change, so it needs its own issue.

## 4. Unknowns left

- v5 target branch: staging or the v5 UI branch (103-file difference).
- `TicketDetailOut` and `TicketCreate` fields vs mobile types.
- Whether the engine reads `lat` and `lng` from `ActionPayload.fields`.
- Whether live technician users carry the `department_code` attribute (the client mapper exists in the export).
- Realm export for `city-os-mobile` (staging `aa4128d`): redirect URI and web origin are `localhost:5173` only, so a public domain needs both added; PKCE S256 is set but direct password grant is still enabled, `fullScopeAllowed` is false; the export has no `frontendUrl` (the live JB realm pins one, per the readiness doc, not re-checked).
- Which of `help:supervision:decide` or `manage` and `respond` the final City Help code will use.
