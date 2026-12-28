---
issue: 43
---
# Live camera video and evidence photos in the app

Date: 24 Dec 2026. PR: #42, on top of #37.

## Problem
- The camera card shows a still picture that changes only on refresh. The City Help web app has live video.
- Photos on AI tickets do not open. Their address is on the camera system's own network, which a phone cannot reach.

## Approach
1. **Pictures:** the BFF reads the ticket with the caller's token, takes the picture address from the ticket, and fetches it. Only hosts in `EVIDENCE_IMAGE_HOSTS` are allowed, also after a redirect. The app sends a ticket and a picture number, never an address.
2. **Live video:** the BFF reads the ticket the same way, then gives a signed link for that one camera, good for 10 minutes. It relays City Help's `cam-hls` service (`LIVE_VIDEO_URL`). The link carries the proof of access because iPhone players cannot send our sign-in header.
3. **App:** a Watch Live button, with the still as the default to save data. hls.js is downloaded only when the button is pressed. Video stops when the app goes to the background.
4. **Photos open full screen in the app.** An installed app has no tabs to open them in.

Both features are off until their setting is filled in.

## Not included
- Boxes around detected objects. City Nexus holds the box (`boundingBox`, in picture pixels) for flood and pothole alerts, but City Help drops it when it makes the ticket. City Help must keep it first; then the app can draw it on the evidence photo.
- Live video for tickets that hold a short camera code (such as `C177`) instead of the camera system's reference.
- Raising the `cam-hls` limit of 8 cameras at once, shared with the web app.

## Before release
- [ ] Try it on a real iPhone and a real Android phone.
- [ ] Try it with a real sign-in against City Help.
- [ ] Fill in the three settings on the DBKL box (see `deploy/README-mobile.md`).
- [ ] Decide whether 8 cameras at once is enough.
