---
issue: 44
---
# Detection box on the evidence photo

Date: 24 Dec 2026. On top of #42. Needs tapway/city-help-2.0#451 to show anything.

## Problem
An officer opening an AI ticket's photo cannot tell what to look at.

## Approach
1. City Help sends `detection_boxes`: the picture's address and the boxes in pixels of that picture.
2. The app draws them as an overlay (SVG with the picture's own size), in the preview and full screen. The photo is not changed.
3. Only on the picture they were measured on. Photos added by officers get none.
4. A box that does not fit inside the picture is not drawn: no box is better than a wrong one.

## Not included
A box on live video or the refreshed camera picture. Those show the road now, not at the time of the detection.
