## Unreleased

### Material redesign (#35)

- **feat(pwa):** Android Material look, with Roboto text and Manrope digits
- **feat(pwa):** five-slot dock (Work, Map, Report, Alerts, Profile) that hides while you scroll; Report shows only for intake roles
- **feat(pwa):** Work tab with an inbox per role (engineer, dispatcher, reviewer, supervisor, operator), counts on each chip, and a role switch for people with several roles
- **feat(pwa):** time range filter on Work: All Time, Today, Backlog, 7 and 30 days
- **feat(pwa):** assign to a department, approve, send back and nudge from the ticket screen
- **feat(pwa):** still image from the ticket's camera, with Refresh and an offline state
- **feat(pwa):** Map tab with the current inbox's tickets as pins, nearby pins grouped, your position, and Open Ticket and Directions
- **feat(pwa):** coordinates shown to 4 decimal places
- **feat(pwa):** warning on Report when the same problem is already reported within 50 m
- **feat(pwa):** choose a CCTV to fill the report location (hidden until City Help offers the camera list, tapway/city-help-2.0#416)
- **feat(pwa):** dock tabs slide between pages, no scrollbars, the report description grows with its text, and Back returns to where a ticket was opened
- **feat(pwa):** Work rows in three fixed lines with the ticket number on the right; long text ends in an ellipsis
- **feat(pwa):** incident types in one A to Z list
- **feat(pwa):** sign-in card tidied: Sign In and Verify buttons, six code boxes
- **feat(pwa):** the dock's tab highlight is one size on every tab; Report slides up from the bottom and Cancel returns to the previous tab
- **feat(pwa):** a half-written report is kept on the phone as a draft until it is sent or discarded, and is deleted on sign-out
- **fix(pwa):** real app icon instead of a blank square, plus an iPhone home screen icon
- **fix(pwa):** Check For Updates is really disabled while it checks
- **fix(pwa):** no tap ripple on segmented tabs
- **chore(pwa):** drop the Tailscale host from the dev server's allowed hosts
- **chore(pwa):** remove the unused Barlow Condensed font package
- **feat(pwa):** keep an unsent report as a draft on the phone

A half-written report was lost on a tab switch, a closed app or a
restart. The form now saves its fields, chosen camera and photos to
the phone (IndexedDB, one draft per officer) shortly after each change
and when the page is left. Opening the report again brings it back
with a Discard button. Submit, Discard and sign-out delete it, so a
shared handset does not keep a caller's phone number. (2026-12-23, 9b8bdd8)
- **feat(pwa):** keep an unsent report as a draft on the phone

A half-written report was lost on a tab switch, a closed app or a
restart. The form now saves its fields, chosen camera and photos to
the phone (IndexedDB, one draft per officer) shortly after each change
and when the page is left. Opening the report again brings it back
with a Discard button. Submit, Discard and sign-out delete it, so a
shared handset does not keep a caller's phone number. (2026-12-23, 9b8bdd8)
- **feat(pwa):** keep an unsent report as a draft on the phone

A half-written report was lost on a tab switch, a closed app or a
restart. The form now saves its fields, chosen camera and photos to
the phone (IndexedDB, one draft per officer) shortly after each change
and when the page is left. Opening the report again brings it back
with a Discard button. Submit, Discard and sign-out delete it, so a
shared handset does not keep a caller's phone number. (2026-12-23, 9b8bdd8)
