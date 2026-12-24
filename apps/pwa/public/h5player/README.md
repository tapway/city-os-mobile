# Hikvision H5player 2.5.1 (vendored)

Browser WebSocket player for Hikvision/Artemis camera streams. Live and
recorded video both go through it; HLS remains an optional server capability.

Included: `h5player.min.js`, `playctrl1`, `playctrl1simd`, `playctrl2`,
`playctrl3` (decode + wasm), `transform` (transcode).
Omitted: `talk`, `talkW` (two-way audio, ~2 MB, unused), and the demo pages.

The loader (`src/lib/hikplayer.ts` for City Help, `src/shared/hikplayer.ts` for
Terra) injects `h5player.min.js` on first use and points `szBasePath` here.

The page must serve two routes on its own origin, because the player derives
the second one itself:

- `/wss/*` → `ws://<media host>:559/*` (the minted stream URL)
- `/media` → `ws://<media host>:559/media` (decoder assets; missing it fails
  with `0x12f910000`)

Do not edit these files; upgrade by replacing the directory and re-running the
player tests.
