---
issue: 41
---

## Plan: Work inboxes by permission, not role name

**Goal:** An officer sees the Work inboxes, ticket buttons and report entry that their City Help permissions allow, so a city with its own role names (MBJB `jbiocc_supervisor`) works without app changes.
**Tech stack:** React 19 + TypeScript PWA (Vite, vitest, oxlint). No BFF change.
**Related skills needed:** tdd
**Estimated tasks:** 3

### Assumptions
- City Help `GET /api/v1/auth/me` returns `permissions` (effective permissions, city-help-2.0#282). Checked: present on `release` and in both box builds (DBKL 17 Dec, MBJB 25 Nov).
- The app already reaches `/api/v1/*` through the BFF proxy with the access token, so the app can call it directly. Checked in `apps/bff/src/proxy.py` and `help-api.ts`.
- Permission codes contain `:` and role codes do not, so both can share one list. Profile's role names already drop anything with `:` (`profile.tsx:23`).
- Mapping, from `cities/*/reference/roles.csv`: Engineer `help:tickets:handle`, Dispatcher `help:tickets:dispatch`, Reviewer `help:tickets:review`, Supervisor `help:supervision:manage`, Operator `help:tickets:intake` (already in `permissions.ts`).

### Simpler Alternative Considered
Add `jbiocc_supervisor` to the role lists. One line, but every new city role needs an app release, and the next MBJB role breaks again. Rejected.

The chosen design is the smallest that follows permissions: the fetched permissions join the session's `roles` list, so the five screens that read `roles` need no change.

## File map
```
MODIFY apps/pwa/src/lib/auth.ts           permissions fetched, cached, merged into roles; cleared on sign-out
MODIFY apps/pwa/src/lib/work-inbox.ts     each inbox names a permission; inboxRoles matches role or permission
MODIFY apps/pwa/src/lib/ticket-filters.ts engineer's opening view also on help:tickets:handle
MODIFY apps/pwa/tests/session-user.test.ts
MODIFY apps/pwa/tests/work-inbox.test.ts
MODIFY apps/pwa/tests/default-view.test.ts
```

### Task 1: Permissions join the session roles
**Files:** `src/lib/auth.ts`, `tests/session-user.test.ts`
**Success criteria:** the three tests below pass.
**Steps:**
1. Tests:
   - `test_loadPermissions_when_me_returns_permissions_adds_them_to_roles`: token roles `['jbiocc_supervisor']`, fetch of `/api/v1/auth/me` returns `{permissions: ['help:tickets:review']}`; after `loadPermissions()`, `getSessionUser().roles` holds both.
   - `test_loadPermissions_when_call_fails_keeps_cached_permissions`: a first load stores permissions; a second load gets a 500; the roles still hold the stored permissions, also after a token refresh (`setAccessToken`).
   - `test_clearAccessToken_drops_stored_permissions`: after `clearAccessToken()`, a new user's token roles hold no permission from the last user.
2. Verify they fail (`loadPermissions` is not exported).
3. Implement in `auth.ts`:
   - module value `permissions: string[]`, read at start from `localStorage['city-os-mobile.permissions']` (bad JSON reads as empty);
   - `export async function loadPermissions(): Promise<void>`: `fetch('/api/v1/auth/me', { headers: { Authorization: 'Bearer <token>' }, signal: AbortSignal.timeout(4000) })`; on ok with an array of strings, store it and write it to localStorage; any error keeps what is stored;
   - `rememberUser` and `hydrateUser` build `roles` as the role list plus `permissions`, without duplicates;
   - `clearAccessToken` empties `permissions` and removes the localStorage key;
   - `bootstrapSession` awaits `loadPermissions()` after `hydrateUser()`. Password, OTP and returning sign-ins all pass through it (`login.tsx:19`, `:44`), so the login page needs no change.
4. Verify they pass.
5. Commit: `feat(pwa): fetch City Help permissions into the session roles (#41)`

### Task 2: Inboxes match a role or a permission
**Files:** `src/lib/work-inbox.ts`, `tests/work-inbox.test.ts`
**Success criteria:** the tests below pass; the existing role-name tests still pass.
**Steps:**
1. Tests:
   - `test_inboxRoles_when_only_permissions_returns_matching_inboxes`: `['jbiocc_supervisor', 'help:tickets:dispatch', 'help:tickets:intake', 'help:tickets:review']` gives `['dispatcher', 'reviewer', 'operator']`.
   - `test_inboxRoles_when_handle_permission_returns_engineer`: `['help:tickets:handle']` gives `['engineer']`.
2. Verify they fail.
3. Implement: `Inbox` gets `permission: string`; set the five codes; `inboxRoles` keeps an inbox when the list has its `role` or its `permission`.
4. Verify they pass.
5. Commit: `feat(pwa): open Work inboxes by permission as well as role name (#41)`

Ticket screen buttons follow with no change: `ticket.$id.tsx:72` calls `inboxRoles` on the session roles.

### Task 3: Engineer's opening view on the handle permission
**Files:** `src/lib/ticket-filters.ts`, `tests/default-view.test.ts`
**Success criteria:** the test below passes; existing default-view tests still pass.
**Steps:**
1. Test: `test_resolveDefaultView_when_handle_permission_probes_new`: roles `['help:tickets:handle']`, unsettled probe, gives `{ view: 'all', probing: true }`.
2. Verify it fails.
3. Implement: one helper `handles(roles)` true for `handling_staff` or `help:tickets:handle`, used at `ticket-filters.ts:22` and `:40`.
4. Verify it passes.
5. Commit: `feat(pwa): engineer opening view by handle permission (#41)`

### After the tasks
- Full PWA suite once, `oxlint`. No full tsc.
- Rebuild the test site; your phone check as an engineer and an Operator on test tickets.
- MBJB check is not possible until MBJB runs this version (see the MBJB catch-up).

### Out of scope
- Showing permissions on the Profile screen.
- Any City Help or BFF change.
- Splitting `roles` and `permissions` into two fields: worth it only if a screen ever needs to tell them apart.
