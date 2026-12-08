---
status: accepted
---

# PWA for City Help v5: evolve city-os-mobile

Date: 2026-12-08. Author: Mohd Saiful (with Claude). Platform pack: UNKNOWN (not retrieved: no `codemax` CLI or `TAPWAY_SPECS_DIR`).

## 1. Problem

`city-os-mobile` is a working PWA + BFF for City Help field staff, but it targets the old City Help event API (6 statuses: OPEN, VERIFIED, ASSIGNED, IN_PROGRESS, RESOLVED, CLOSED). City Help v5 (`city-help-2.0`) has moved on: lanes/roles, severity preset, auto-assign, send back, HUD UI. Goal: one PWA that lets every role do its part of the v5 work order journey from a personal phone.

## 2. Confirmed intent

- **Outcome:** `city-os-mobile` becomes the phone version of City Help v5, covering the whole work order journey and its statuses.
- **Users:** technicians mainly; supervisors for verification, approve and send back; other roles can sign in. Personal phones, mostly Android, some iPhone.
- **Connection:** public HTTPS for PWA and BFF. Keycloak same-origin. City Help and databases stay private.
- **Native:** a GPS fix per action. Camera, gallery, file picker, push, PDF view or download, all as a PWA. iOS push only after Add to Home Screen.
- **Design:** same Terra HUD tokens and fonts as v5 web, Title Case labels, follow the phone's light/dark setting. Light theme decided after the phone-screen check (section 4).
- **Out of scope:** background tracking, native wrapper (Capacitor), web dashboards and admin screens, Phase 2 Kafka-to-SSE and camera WHEP.
- **Success (unconfirmed, my guess):** a technician or SV completes a v5 work order on a personal phone, readable outdoors, with a responsive-audit pass at 360 to 430 px.

## 3. What exists today (read from `repos/city-os-mobile`, not run against the real API)

- Stack: React 19, Vite 7, TanStack Router/Query, Tailwind v4, Workbox; FastAPI BFF (PKCE, HttpOnly refresh cookie, proxy, MinIO uploads).
- Screens: login, tickets list and detail, create ticket, attendance, notifications.
- Native already built: GPS fix (under 5 minutes old) on each update, photo evidence, IndexedDB offline queue, Web Push (VAPID) plus in-app bell, install prompt, English and Malay.
- Not built: map view, pull-to-refresh, file or PDF handling, haptics, light theme.
- Known blocker, undecided in its docs: `city-os` realm pins `frontendUrl` to `http://deploy-keycloak-1:8080`, which a public browser cannot resolve.

### 3.1 Stack, exposure and City Guard

**Stack** (from README and `package.json`, not run against live services): PWA is React 19, Vite 7, TanStack Router/Query, Tailwind v4, Radix, Workbox, IndexedDB (`idb`). BFF is FastAPI, httpx, the `city-guard` library. Auth is Keycloak OIDC code flow with PKCE. Photos go to MinIO through the BFF. Web Push (VAPID) is sent from the BFF. Tests: Vitest, pytest, Playwright.

**What must be public, what stays private**

| Component | Exposure | Why |
|---|---|---|
| PWA static files | Public HTTPS | Install and push need a real HTTPS domain |
| BFF | Public HTTPS | The only thing the phone calls for data |
| Keycloak login pages | Public, or behind a same-origin proxy | The browser is redirected there to sign in |
| City Help API | Private | BFF calls it server to server |
| MinIO, databases | Private | Photos are written and served back by the BFF |

City Help does not need a public domain. The BFF host must reach City Help privately, which limits where the BFF can run.

**City Guard is involved, in three places**
- **Keycloak client:** the mobile app has its own client `city-os-mobile` in the `city-os` realm. City Guard owns its realm export, mappers and origin variable (`city-os-mobile` origin variable is a "later" item after city-guard PR #49 in its handoff).
- **Token check:** the BFF uses the City Guard library. Tokens must carry `aud` and `realm_access.roles` (mappers were added in the earlier readiness work).
- **Roles:** City Guard's decided role map (city-guard #72, 7 Dec; seven roles, technician is the engineer role) uses Help permissions `help:tickets:intake`, `dispatch`, `handle`, `review`, `note`, `help:supervision:decide`. The mobile app's `permissions.ts` only checks intake roles (`help:tickets:intake`, `intake_officer`, `help:tickets:write`, `*`); `intake_officer` and `help:tickets:write` are not in the new map, and it has no check for handle, review or supervision decide. Mapping the app to the new permission names is part of step 3 and 4 below. Source: `projects/keycloak-sso/notes/role-permission-table-2026-12-07.md` (internal).

**Open City Guard items that touch this work**
- Password grant: City Guard's handoff says `city-os-mobile` defaulted to `AUTH_MODE=password`, so its hardening (#40) waited for PKCE (#38). This repo's README says PKCE. Which mode is live: UNKNOWN (not retrieved: not checked in `apps/bff/.env.example` or on a box).
- Automated reviews repeatedly flagged `fullScopeAllowed` and the password grant on this client; City Guard tracks them as #40 and #41.
- `frontendUrl` for the public hostname is a realm change. It moves the `iss` claim for every validating service, so it belongs in City Guard's plan (one realm, #72), not in this repo.
- Sources are City Guard's own handoff and local notes, dated before 8 Dec. Re-check before acting.

## 4. Phone-screen findings (stubbed data, 360/390/430 px, Chromium and WebKit, 8 Dec)

Screenshots: scratchpad `shots/` (volatile). Metrics are my own checks, not the `/responsive-audit` skill.

| Finding | Evidence | Action |
|---|---|---|
| HUD readable on small screens | No horizontal overflow, no text under 12 px, WebKit matches Chromium | Keep tokens |
| Dark only | 0 `prefers-color-scheme` rules; light and dark renders identical | Add light variant; sun-glare test on a real phone outdoors |
| Header title cut at 360 px | "CITY OS OPERATI…" | Shorten or drop the title on small widths |
| Small tap targets | Bell 24x20, Back/Cancel about 18 px tall, priority chips 36, inputs 38 to 42, Refresh 32 | Raise to 44 px minimum |
| Status chip row hides chips | "Assigned" half visible; v5 has more statuses | Replace with a status filter sheet or grouped tabs |
| Heavy monospace caps | Titles, labels, buttons all monospace caps | Keep for badges and IDs; sans for titles and buttons |
| Primary action below the fold | Ticket detail puts description, SLA, location, comment before actions | Sticky action bar; SV verify and send back visible first |

## 5. Options (each option is its own section below)

## Option: Evolve city-os-mobile in place (recommended)

Keep the PWA + BFF. Move the data layer (`help-api.ts`, `packages/schemas`) to the v5 API contract one lane at a time, show screens and actions by role from the server's `available_actions`, add an SV verify and approve view, and fix the findings in section 4.

- **Pros:** reuses auth, offline queue, push, GPS, uploads, i18n and 23 merged PRs of tested work. Each role ships as its own small PR. Matches the confirmed intent.
- **Cons:** two UIs (web HUD, mobile) to keep consistent; contract drift risk until schemas are shared.
- **Complexity:** Medium.
- **Platform fit:** UNKNOWN (not retrieved: platform pack unavailable).
- **Grounding:** UNKNOWN (not retrieved: platform pack unavailable; no `codemax` CLI or `TAPWAY_SPECS_DIR`). Local evidence: `repos/city-os-mobile/README.md`, `docs/brainstorming/pwa-field-officer-readiness.md`.

## Option: Make the v5 web app itself installable and responsive

Add a manifest and service worker to `city-help-2.0` web, and make its HUD pages responsive. Retire or freeze `city-os-mobile`.

- **Pros:** one codebase and one UI; no contract drift.
- **Cons:** loses the BFF, offline queue, GPS-per-action rule and MinIO upload path, all of which would be rebuilt. The v5 HUD is a desktop dual-panel layout; every page needs a mobile redesign. Public exposure of the whole v5 web app, not just a thin BFF.
- **Complexity:** High.
- **Platform fit:** UNKNOWN (not retrieved: platform pack unavailable).
- **Grounding:** UNKNOWN (not retrieved: platform pack unavailable). Not chosen: contradicts the confirmed intent to evolve `city-os-mobile`.

## Option: New mobile shell reusing v5 packages

Create a new mobile app that imports v5 UI components and API client from shared packages, and drop the current screens.

- **Pros:** the strongest consistency with v5 web; the cleanest contract.
- **Cons:** needs shared packages that may not exist yet (UNKNOWN, not checked); throws away working mobile screens; the longest time to a usable app.
- **Complexity:** High.
- **Platform fit:** UNKNOWN (not retrieved: platform pack unavailable).
- **Grounding:** UNKNOWN (not retrieved: platform pack unavailable). Not chosen for now: revisit only if the v5 contract gap (section 7) is large.

## Option: PWA plus Capacitor wrapper

The evolve-in-place PWA packaged as Play Store and App Store apps with Capacitor. Same code, native shell for push and install.

- **Pros:** reliable iOS push without the Add to Home Screen step; installing is easier on personal phones; store presence.
- **Cons:** store accounts and review, two release channels, plugin upgrades. Contradicts the confirmed "no native wrapper for now" (GPS fix per action needs no wrapper).
- **Complexity:** Medium on top of evolving in place.
- **Platform fit:** UNKNOWN (not retrieved: platform pack unavailable).
- **Grounding:** UNKNOWN (not retrieved: platform pack unavailable). Not chosen now: fallback if iOS push proves too unreliable on personal iPhones.

## Option: Server-driven views (refinement of evolving in place)

The BFF returns a ready-made view per role from v5 (statuses, allowed actions, form fields). The PWA only renders it. The app already reads `available_actions` from the server, so this extends an existing pattern.

- **Pros:** less contract drift; v5 workflow changes need no PWA release.
- **Cons:** the BFF grows a view layer to maintain and test; the BFF is currently a thin proxy by design.
- **Complexity:** Medium on top of evolving in place.
- **Platform fit:** UNKNOWN (not retrieved: platform pack unavailable).
- **Grounding:** UNKNOWN (not retrieved: platform pack unavailable). Local evidence: `available_actions` in `apps/pwa/src/lib/help-api.ts`. Decide after the step 1 contract gap check.

## Option: Chat bot for technicians, PWA for supervisors only

A WhatsApp or Telegram bot sends assignments and takes photos and shared location from technicians. The PWA covers supervisor verification and approvals.

- **Pros:** nothing to install for technicians; they already use the app.
- **Cons:** WhatsApp Business API cost and approval; a shared location is chosen by the user, a weaker evidence than the in-app fresh GPS fix; thinner audit trail; offline behaviour is the chat app's, not ours. Does not cover "all roles use the PWA" as confirmed.
- **Complexity:** Medium to High (new bot service, identity linking to Keycloak users).
- **Platform fit:** UNKNOWN (not retrieved: platform pack unavailable).
- **Grounding:** UNKNOWN (not retrieved: platform pack unavailable). Not chosen: conflicts with the confirmed intent and GPS evidence rule.

## Option: Separate `/m` mobile routes inside the v5 web app

Mobile-first routes in `city-help-2.0` that reuse v5 components and call the v5 API directly; the app is installable.

- **Pros:** one codebase and one contract.
- **Cons:** the whole v5 web app is exposed on public HTTPS, not a thin BFF; offline queue, uploads and the GPS rule are rebuilt; a lighter version of making the v5 web app installable.
- **Complexity:** High.
- **Platform fit:** UNKNOWN (not retrieved: platform pack unavailable).
- **Grounding:** UNKNOWN (not retrieved: platform pack unavailable). Not chosen: contradicts the confirmed intent to evolve `city-os-mobile`.

Not examined: `tapway/samurai-central-mobile-app-react-native` exists on GitHub. Whether it is related or reusable is UNKNOWN (not retrieved: repo not opened).

## 6. Evaluation

| | Simplicity | Fit to intent | Testability | Speed |
|---|---|---|---|---|
| Evolve in place | Good | Best | Existing unit, BFF and Playwright suites | Fastest to first role |
| Installable v5 web app | Poor | Poor | Rebuild offline and GPS tests | Slowest |
| New shell on shared packages | Medium | Medium | New | Slow |
| Capacitor wrapper | Medium | Poor (wrapper excluded for now) | The evolve-in-place tests plus device tests | Slow (store review) |
| Server-driven views | Medium | Good | Needs BFF view tests | Medium |
| Chat bot | Poor | Poor (not all roles, weak GPS evidence) | New bot tests | Medium |
| Mobile routes in v5 web | Poor | Poor | Rebuild offline and GPS tests | Slow |

## 7. Recommendation

**Evolve in place**, in this order, one PR per step, all branched from `staging`:

1. v5 contract gap check (read-only): list the v5 endpoints, statuses, lanes and actions against `help-api.ts`. Output: a table in this folder.
2. Mobile fixes from section 4 (tap targets, header, sticky action bar, status filter), still on the old contract.
3. Technician lane on v5 (accept, start with GPS, evidence, resolve, send back).
4. SV verify and approve view.
5. Light theme variant, after a real-phone outdoor test.
6. Public deployment decisions: HTTPS domain, `frontendUrl` or same-origin Keycloak proxy, push on iOS (Add to Home Screen prompt).

Later triggers: adopt server-driven views if the step 1 gap check shows large drift; adopt the Capacitor wrapper if iOS push is unreliable on personal iPhones; the chat bot, the `/m` routes and the installable v5 web app stay rejected.

Assumptions that would change this: the v5 API is not reachable from the BFF without major change (then the new shell on shared packages); public exposure of the BFF is refused (then no PWA on personal phones at all).

## 8. Open items

- v5 contract gap: UNKNOWN (not retrieved: not compared yet).
- Which statuses and actions each role gets: UNKNOWN (not retrieved: depends on step 1).
- `frontendUrl` fix: undecided platform change (moves the `iss` claim for every validating service, or needs a rewriting proxy).
- Success criteria wording: my guess, unconfirmed.
- Whether a shared UI or token package exists between v5 web and mobile: UNKNOWN (not retrieved: not checked).
- Process: under the Issues-first rule, an issue with a task list is needed before any code, branch or config change.

## 9. Phone design draft (8 Dec, agreed by the user, not built)

Draft screens (private canvas, sample data, not rendered on a real phone): https://claude.ai/artifact/Qhkapnz6epcRfafgLfGJkR

**Decisions**

- Fonts: Manrope for text, JetBrains Mono for work order IDs, status badges, SLA timers and times. Both bundled in the app (`@fontsource`), not loaded from Google, so they work offline.
- Colours: the Terra HUD dark theme from `styles.css` (navy ground, cyan accent), plus a light variant (teal `#0e7490` in place of cyan) for the outdoor test. Light is not final until tested on a real phone in sun.
- Glass: frosted cards, header and bars over soft glows. A Glass Effect switch in Settings turns it off. Contrast on glass is not measured.
- Sizes: main action buttons 44 px; tabs, theme and language switches 38 px; chips and Approve, Reject, Navigate 40 px. Segments and chips are below the 44 px guideline on purpose (user found larger ones bulky).
- No map. A Navigate button opens the phone's own maps app at the work order's `lat` and `lng` (both are optional in the v5 detail, so hide the button when null). Checked in code on `feat/city-help-v5-ui` (60fab9d9), not against a live API.
- Sign in: one Sign In button that starts the Keycloak redirect. No password form, since the plan retires the password grant on this client.
- Every action takes a fresh GPS fix. Button states drawn: default, pressed, taking a GPS fix, GPS failed with Try Again, disabled until a reason is typed.
- Gestures: pull down to refresh (custom, because `styles.css` sets `overscroll-behavior: none`) plus a Refresh button. Swipe in the supervisor queue only: right to verify, left to send back. A swipe opens the confirm step and never commits. Every swipe has a button on the detail screen. No swipe on the technician list.
- Settings: Theme (Auto, Dark, Light), Language, Push Alerts switch (iPhone needs Add to Home Screen first), Glass Effect switch, Sign Out.
- Loading: grey placeholder cards for the list and a placeholder layout for the detail screen (soft shimmer, stops with the phone's reduce-motion setting, marked busy for screen readers). A short Launch screen, "Checking Your Session", shows while the saved login is checked.
- Offline: a bar under the header, "Offline. N Updates Waiting To Send", plus "Update Waiting To Send" on each affected work order. The count comes from the existing offline queue.
- Empty and error: "No Work Orders" with Refresh, "Nothing To Review" on the supervisor queue, and "Could Not Load Work Orders" with Try Again.

**Screens drawn (dark and light):** Sign In, work order list, work order detail, send back sheet, supervisor queue, supervisor review, Profile and Settings, Button States, Swipe Actions, Pull To Refresh, Loading List, Loading Detail, Launch, Offline, Empty List, Empty Queue, Load Error.

**Not decided or not checked**

- Wording is a guess: Awaiting Review, Verify, Send Back To Technician, Requests, Field Work Orders, and the text on the empty, error and offline screens.
- "Approvals" is drawn as extension requests only.
- No home-screen icon designed; current files in `apps/pwa/public/icons/` look like placeholders and there is no iPhone touch icon.
- Android and iPhone edge back-swipe may clash with swipe actions: test on real phones.
- Blur cost on low-end Android: test.
