"""Where a ticket is, in words: the camera's short code and its road.

AI tickets hold a raw camera ID and coordinates, which nobody recognises. City Nexus
names its cameras "C026 JALAN GOMBAK". City Help sends that name itself from
tapway/city-help-2.0#394 on; the app asks here only when it did not.
"""
import logging
import math
import re

import httpx
from fastapi import APIRouter, HTTPException, Request

from .media import CAMERA_REF, _read_ticket
from .proxy import get_http_client
from .settings import settings

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/mobile")

# The same rule as City Help's app/core/camera_names.py: a short code with a digit, then the road.
_NAME = re.compile(r"^(?=\S*\d)([A-Za-z0-9]{2,10})\s+(.+)$")
_RAW_ID = re.compile(r"[0-9a-fA-F]{20,}")
# Farther away, a camera's road is often not the ticket's road.
NEAR_METRES = 100
TIMEOUT_SECONDS = 5.0


def _word(w: str) -> str:
    return w if w.startswith("(") or not re.search(r"[AEIOUaeiou]", w) else w[:1].upper() + w[1:].lower()


def split_name(name: str) -> tuple[str | None, str | None]:
    """("C026", "Jalan Gombak"); a name without a road gives (name, None)."""
    name = " ".join(name.split())
    m = _NAME.match(name)
    if m:
        return m.group(1), " ".join(_word(w) for w in m.group(2).split())
    return (name if name and not _RAW_ID.search(name) else None), None


def _name(entity: dict) -> str:
    value = entity.get("ngsi-ld:name") or entity.get("name")
    return value if isinstance(value, str) else ""


def _metres(entity: dict, lat: float, lng: float) -> float:
    try:
        x, y = entity["location"]["coordinates"][:2]
        return math.hypot((x - lng) * 111_320 * math.cos(math.radians(lat)), (y - lat) * 110_540)
    except (KeyError, TypeError, ValueError):
        return math.inf


async def _directory(path: str = "", **params) -> object:
    """One read of City Nexus's camera list; None when it does not know the camera."""
    resp = await get_http_client().get(
        f"{settings.camera_directory_url.rstrip('/')}/entities{path}",
        params={"options": "keyValues", **params},
        timeout=TIMEOUT_SECONDS,
    )
    if resp.status_code == 404:
        return None
    resp.raise_for_status()
    return resp.json()


async def _nearest_road(lat: float, lng: float) -> str | None:
    found = await _directory(
        type="Camera", limit="100", georel=f"near;maxDistance=={NEAR_METRES}",
        geometry="Point", coordinates=f"[{lng},{lat}]",
    )
    cameras = [e for e in found if isinstance(e, dict)] if isinstance(found, list) else []
    for entity in sorted(cameras, key=lambda e: _metres(e, lat, lng)):
        road = split_name(_name(entity))[1]
        if road and _metres(entity, lat, lng) <= NEAR_METRES:
            return road
    return None


@router.get("/tickets/{uid}/place")
async def ticket_place(uid: str, request: Request):
    """`near` is true when the road is that of the closest named camera, not the ticket's own."""
    ticket = await _read_ticket(uid, request)
    if not settings.camera_directory_url:
        raise HTTPException(404, "Place names are not available")
    camera = road = None
    near = False
    ref = str(ticket.get("camera_id") or "")
    lat, lng = ticket.get("lat"), ticket.get("lng")
    try:
        if CAMERA_REF.match(ref):
            entity = await _directory(f"/urn:ngsi-ld:Camera:hcm-artemis-{ref}")
            if isinstance(entity, dict):
                camera, road = split_name(_name(entity))
        if not road and isinstance(lat, (int, float)) and isinstance(lng, (int, float)):
            road = await _nearest_road(lat, lng)
            near = road is not None
    except (httpx.HTTPError, ValueError) as exc:
        logger.error("place lookup failed: %s", type(exc).__name__)
        if not camera:
            raise HTTPException(502, "Place names are not available right now")
    return {"camera": camera, "road": road, "near": near}
