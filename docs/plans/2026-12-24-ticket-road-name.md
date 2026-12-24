---
issue: 46
---
# Road name instead of coordinates

Date: 24 Dec 2026. On top of #45.

## Problem
AI tickets on DBKL store "Camera: <32-character ID>" as the location (405 of 407 in the last 7 days). The app hides the ID, so officers see coordinates, which do not tell them where to go or which camera to look for.

## Approach
1. Show City Help's own location text when it is readable, with the camera code in front. City Help sends both from tapway/city-help-2.0#394 on, which DBKL does not have yet.
2. Otherwise the app asks the BFF, which reads the ticket with the caller's token and looks up the camera in City Nexus's camera list (`CAMERA_DIRECTORY_URL`): "C026 · Jalan Gombak".
3. When the camera is unknown or its name has no road, use the closest named camera within 100 m and say so: "Near Jalan Puchong".
4. Coordinates only when all of that fails. Open in Maps still uses the exact position.

No outside map service is used, so ticket positions stay inside the city's network.

## Not included
Road names in the ticket list. City Help's next release gives the list its road names without a lookup per row.
