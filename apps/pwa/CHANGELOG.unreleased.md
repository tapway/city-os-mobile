## Unreleased

- **ci:** enforce staging-only merges to master (2026-11-05, a77ac3d)
- **ci:** enforce staging-only merges to master (2026-11-05, a77ac3d)
- **ci:** require a plan and a docs decision on pull requests (#22)

* ci: require a plan and a docs decision on pull requests

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>

* ci: give the workflow callers read-only permissions

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>

---------

Co-authored-by: Claude Sonnet 5.5 <noreply@anthropic.com> (2026-11-26, 186c692)
- **ci:** require a plan and a docs decision on pull requests (#22)

* ci: require a plan and a docs decision on pull requests

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>

* ci: give the workflow callers read-only permissions

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>

---------

Co-authored-by: Claude Sonnet 5.5 <noreply@anthropic.com> (2026-11-26, 186c692)
- **ci:** require a plan and a docs decision on pull requests (#22)

* ci: require a plan and a docs decision on pull requests

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>

* ci: give the workflow callers read-only permissions

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>

---------

Co-authored-by: Claude Sonnet 5.5 <noreply@anthropic.com> (2026-11-26, 186c692)
- **feat(pwa):** refresh control on the ticket page, reload it when the officer returns (2026-12-18, e82a67e)
- **feat(pwa):** refresh control on the ticket page, reload it when the officer returns (2026-12-18, e82a67e)
- **feat(pwa):** pull down to refresh, replacing the refresh button on the ticket page (2026-12-18, bd075a3)
- **feat(pwa):** pull down to refresh, replacing the refresh button on the ticket page (2026-12-18, bd075a3)
- **feat(pwa):** pull down to refresh, replacing the refresh button on the ticket page (2026-12-18, bd075a3)
- **feat(pwa):** move Sign Out Of All Devices under Sign Out (#33) (2026-12-18, 1b9929b)
- **feat(pwa):** move Sign Out Of All Devices under Sign Out (#33) (2026-12-18, 1b9929b)

### Material redesign (#35)

- **feat(pwa):** Android Material look, with Roboto text and Manrope digits
- **feat(pwa):** five-slot dock (Work, Map, Report, Alerts, Profile) that hides while you scroll; Report shows only for intake roles
- **feat(pwa):** Work tab with an inbox per role (engineer, dispatcher, reviewer, supervisor, operator), counts on each chip, and a role switch for people with several roles
- **feat(pwa):** time range filter on Work: All Time, Today, Backlog, 7 and 30 days
- **feat(pwa):** assign to a department, approve, send back and nudge from the ticket screen
- **feat(pwa):** still image from the ticket's camera, with Refresh and an offline state
- **feat(pwa):** Map tab with the current inbox's tickets as pins, your position, and Open Ticket and Directions
- **feat(pwa):** coordinates shown to 4 decimal places
- **feat(pwa):** warning on Report when the same problem is already reported within 50 m
- **feat(pwa):** choose a CCTV to fill the report location (hidden until City Help offers the camera list, tapway/city-help-2.0#416)
- **feat(pwa):** dock tabs slide between pages, no scrollbars, the report description grows with its text, and Back returns to where a ticket was opened
- **fix(pwa):** real app icon instead of a blank square, plus an iPhone home screen icon
- **fix(pwa):** Check For Updates is really disabled while it checks
- **chore(pwa):** drop the Tailscale host from the dev server's allowed hosts
- **feat(pwa):** pick a CCTV to fill the report location (#35) (2026-12-22, 8da44a6)

### Alerts and verify swipe (#39)

- **feat(pwa):** Alerts in Today and Earlier with action alerts first; the badge counts only your unread action alerts, read state is kept per officer, opening a ticket clears its alerts, and swiping an alert marks it read or unread
- **feat(pwa):** Operators swipe AI detections in Verify: right to confirm, left to mark false positive, with the detection image and 5 seconds to Undo
