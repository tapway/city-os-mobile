---
issue: 24
title: City OS Mobile on City Help v5
date: 2026-12-08
---

# City OS Mobile on City Help v5: Implementation Plan

**Goal:** Evolve `city-os-mobile` in place into the phone version of City Help v5, so technicians and supervisors can do the whole work order journey from a personal phone.

**Problem:** The app targets the old City Help flow with 6 field actions. City Help v5 has work orders, a review lane, send back and role permissions.

**Out of scope:** Background tracking, native wrapper, web dashboards and admin screens, Phase 2 Kafka-to-SSE and camera WHEP, the coordinator `route` action.

**Decision record:** `docs/brainstorming/pwa-v5-field-lane.md`. Contract check: `docs/brainstorming/pwa-v5-contract-gap.md`.

## Branch 0: docs/pwa-v5-brainstorm

### Task 0.1: Record the decision and the contract gap

**Files:**
- Create: `docs/brainstorming/pwa-v5-field-lane.md`
- Create: `docs/brainstorming/pwa-v5-contract-gap.md`
- Create: `docs/plans/2026-12-08-pwa-v5-brainstorm.md`

**Acceptance:**
- [ ] `audit`, `contracts` and `Docs impact` pass on this pull request
- [ ] No code, config or deploy file changes

## Later steps (each is its own pull request into `staging`, tracked in #24)

1. Gap check and target: confirm the City Help branch to build against, and check live technician users have `department_code`.
2. Phone layout fixes on the current contract.
3. Technician lane on v5, with send back.
4. Supervisor lane: review queue, verify, send back, request approvals.
5. Light theme after a real-phone outdoor test, then `/frontend-verify`.
6. Public deployment.

## Test plan

- Docs only. Read the `audit`, `contracts` and `Docs impact` results on the pull request.
