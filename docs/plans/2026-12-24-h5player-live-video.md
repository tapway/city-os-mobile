---
issue: 47
---
# Live video with H5player, HLS as the fallback

Date: 24 Dec 2026. On top of #48. Fast start needs tapway/city-help-2.0#457.

## Problem
City Help plays camera video with Hikvision's H5player. The app plays HLS only, which starts slower and is limited to 8 cameras at once, shared with City Help.

## Approach
1. **Same player as City Help:** its files are copied to `public/h5player` (about 14 MB). They load on Watch Live only and are left out of the app's offline download.
2. **Address:** the BFF asks City Help for the ticket camera's H5player address with the caller's own token, and sends the HLS link beside it.
3. **Relay:** phones cannot reach the camera system, so the BFF relays the player's two sockets (`/wss/` and `/media`). A camera's address names a media server that is usually out of reach. Any media server can play any camera, so the BFF uses the ones in `MEDIA_WS_HOSTS` and tries the next when one is down.
4. **Fallback:** HLS when H5player gives an error, stops, or shows no picture in 10 seconds.
5. iPhones have no MediaSource, so there the player decodes the video itself.

## Access
- Watch Live reads the ticket with the caller's own token, then sets a signed cookie that lasts as long as the live link (10 minutes). Both sockets need that cookie and must come from our own app's address, and both close when the link ends.
- The address also holds a token for one camera, which the media server checks. City Help relies on that token alone.
- Only `openUrl/<token>` addresses and `/media` are relayed, and only to the listed servers.

## Not included
Recorded video, and other cameras near the ticket.
