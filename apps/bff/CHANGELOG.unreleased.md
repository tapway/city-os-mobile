## Unreleased

- **feat(alerts):** in-app bell and Web Push device alerts (#19)

- bell in the header with an unread badge; polls only while the tab is visible
- /notifications: list, mark one/all read, deep link to the ticket; department
  rows are a shared inbox, so the UI says 'marked read' rather than claiming
  the individual read it
- device alerts panel: capability/permission state machine (https, PushManager,
  iOS install gate, server switch, blocked), enable/disable
- service worker: push (bilingual payload, safe in-app click target), tag so a
  retry replaces instead of stacking; subscription-change leaves a flag the app
  consumes on next open (a worker has no access token)
- sign-out unsubscribes this browser, so a shared handset stops receiving the
  previous officer's alerts; sign-in refreshes the role snapshot
- unit tests (notifications client, push API, state machine, payload mapping,
  resubscribe flag) and Playwright specs for bell/list/mark-read/toggle states
- docs: implementation plan (2026-11-02, 625d0fa)
- **docs:** name the approach section in the contract gap check (2026-12-08, 03ba186)
- **fix(auth):** one-time code at sign-in, City Help client roles, prefix-limited evidence uploads

Found on a real phone test against DBKL. Password sign-in takes an optional one-time code (#26). Roles include the city-help client roles (#27). Evidence uploads work with a prefix-limited storage account (#28). (2026-12-18, a469e96)
- **ci:** require a plan and a docs decision on pull requests (#22)

* ci: require a plan and a docs decision on pull requests

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>

* ci: give the workflow callers read-only permissions

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>

---------

Co-authored-by: Claude Sonnet 5.5 <noreply@anthropic.com> (2026-11-26, 186c692)
