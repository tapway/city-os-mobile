---
issue: 27
title: Sign-in with a one-time code, City Help client roles, and evidence uploads on a limited account
date: 2026-12-18
---

# Sign-in with a one-time code, City Help client roles, and evidence uploads on a limited account — Implementation Plan

**Goal:** A DBKL officer with a one-time code can sign in on the phone, see the report button when City Help allows it, and finish a ticket with a photo, against real DBKL data.

**Problem:** Found on a real phone test against DBKL: password sign-in had no field for the one-time code (#26); the app read only realm roles, so City Help permissions held as client roles never reached it (#27); and evidence uploads need an object-store account (#28). The app also needs the user's name, which the DBKL tokens did not carry (fixed in the realm, see the change record).

**Out of scope:** Who can read attachments afterwards (city-help-2.0#369). The hosted login page (city-guard#40). Screens for assign, review and supervision. The public address.

## Branch 1: feat/otp-password-signin

### Task 1.1: One-time code at sign-in (#26)

**Files:**
- Modify: `apps/bff/src/auth.py`, `apps/bff/src/pkce.py`
- Modify: `apps/pwa/src/lib/password-login.ts`, `apps/pwa/src/routes/password-login-form.tsx`, `apps/pwa/src/i18n/en.ts`, `apps/pwa/src/i18n/ms.ts`

**Acceptance:**
- [ ] An optional code field is sent as `totp`, with spaces removed, only when filled in
- [ ] A wrong code reads like a wrong password and is never logged or returned

### Task 1.2: City Help client roles (#27)

**Files:**
- Modify: `apps/bff/src/auth.py`, `apps/pwa/src/lib/auth.ts`

**Acceptance:**
- [ ] The user's roles include the `city-help` client roles from either token, and no other client's roles
- [ ] A user with `help:tickets:intake` sees the report button

### Task 1.3: Evidence uploads on a prefix-limited account (#28)

**Files:**
- Modify: `apps/bff/src/uploads.py`

**Acceptance:**
- [ ] An upload does not check or create the bucket, and the client is given a fixed region, so a prefix-limited account works
- [ ] A photo from the phone lands under `mobile-attachments/` and shows in the City Help web app

## Test plan

- BFF and app unit tests, each new test failed before the change
- Phone test against DBKL over a public address: sign in with a code, report, accept, start, resolve, add a photo, clock in and out (done 18 Dec)
