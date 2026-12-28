---
issue: 30
title: Count the sign-in caller from the trusted end of the forwarded address
date: 2026-12-18
---

# Count the sign-in caller from the trusted end of the forwarded address — Implementation Plan

**Goal:** A caller cannot dodge the sign-in, refresh or upload limit by sending a forged `X-Forwarded-For`.

**Problem:** The limiter counted the first entry of the header, which the client chooses. 33 attempts with a different value each time were never refused.

**Out of scope:** The limits themselves, hosted sign-in (city-guard#40), and Keycloak brute-force settings (checked separately, read-only).

## Branch 1: fix/rate-limit-forwarded-address

### Task 1.1: Count from the right

**Files:**
- Modify: `apps/bff/src/ratelimit.py`, `apps/bff/src/settings.py`, `apps/bff/tests/test_ratelimit.py`
- Modify: `apps/bff/.env.example`, `deploy/.env.mobile.example`, `deploy/docker-compose.mobile.yml`, `deploy/README-mobile.md`

**Acceptance:**
- [ ] A forged first entry does not give a new bucket
- [ ] `TRUSTED_PROXY_HOPS` sets how many entries from the right are trusted; with 0 no header is trusted
- [ ] A header that cannot be trusted (0, or shorter than the proxy count) is counted in one shared bucket
- [ ] The documented single-proxy setups keep working with the default
