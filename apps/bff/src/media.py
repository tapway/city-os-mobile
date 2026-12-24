"""Ticket pictures and live camera video for the PWA.

AI tickets store a picture address on the camera system's own network, and live
video comes from a service that checks no login. A phone can reach neither, so the
BFF fetches both.

Access is City Help's: every picture and every live link first reads the ticket with
the caller's own token. The caller names a ticket, never an address, so these routes
cannot be pointed at another host.
"""
import base64
import hashlib
import hmac
import logging
import re
import secrets
import time
from urllib.parse import quote, urljoin, urlparse

import httpx
from fastapi import APIRouter, HTTPException, Request, Response

from .proxy import get_http_client
from .settings import settings

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/mobile")

TICKET_UID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
CAMERA_REF = re.compile(r"^[0-9a-f]{32}$")
LIVE_FILE = re.compile(r"^(stream\.m3u8|seg\d{1,20}\.ts)$")
MAX_REDIRECTS = 3
# The video service waits up to 12 s for a camera's first picture.
LIVE_TIMEOUT_SECONDS = 20.0
# City Help's answer for an H5player address. Slower than this and HLS is quicker.
WS_LINK_SECONDS = 6.0
LIVE_COOKIE = "live_video"
WS_PATH = re.compile(r"^/wss/(?:@[0-9.]{7,15}/)?openUrl/[A-Za-z0-9_-]{1,512}(?:\?[^#\s\\]*)?$")

# Signs live links. Made at start and never stored: a restart only means pressing
# Watch Live again. The BFF runs as one process.
_LINK_KEY = secrets.token_bytes(32)

_image_client: httpx.AsyncClient | None = None


def _get_image_client() -> httpx.AsyncClient:
    """Separate client, so skipping the certificate check never reaches other calls."""
    global _image_client
    if _image_client is None:
        _image_client = httpx.AsyncClient(
            timeout=httpx.Timeout(10.0, connect=5.0),
            follow_redirects=False,
            verify=settings.evidence_image_verify_tls,
        )
    return _image_client


async def close_image_client() -> None:
    global _image_client
    if _image_client is not None:
        await _image_client.aclose()
        _image_client = None


async def _read_ticket(uid: str, request: Request) -> dict:
    """The ticket as City Help shows it to this caller, or City Help's own refusal."""
    auth = request.headers.get("Authorization") or ""
    if not auth.startswith("Bearer "):
        raise HTTPException(401, "Missing Bearer token — please log in")
    if not TICKET_UID.match(uid):
        raise HTTPException(404, "Ticket not found")
    try:
        resp = await get_http_client().get(
            f"{settings.city_help_api_url}/api/v1/events/{uid}",
            headers={"Authorization": auth},
            timeout=settings.proxy_timeout_seconds,
        )
    except httpx.HTTPError as exc:
        logger.error("ticket read failed: %s", type(exc).__name__)
        raise HTTPException(502, "City Help API unreachable")
    if resp.status_code in (401, 403, 404):
        raise HTTPException(resp.status_code, "Ticket not available")
    if resp.status_code != 200:
        raise HTTPException(502, "City Help API request failed")
    try:
        ticket = resp.json()
    except ValueError:
        ticket = None
    if not isinstance(ticket, dict):
        raise HTTPException(502, "City Help API request failed")
    return ticket


# ------------------------------------------------------------------ pictures


def _allowed_image_url(url: str) -> bool:
    try:
        parts = urlparse(url)
        port = parts.port
    except ValueError:
        return False
    return (
        parts.scheme in ("http", "https")
        and parts.username is None
        and port in (None, 80, 443)
        and parts.hostname in settings.evidence_image_hosts_list
    )


def _image_type(head: bytes) -> str | None:
    """From the bytes, not the label the camera system sends."""
    if head.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"
    return None


async def _download_image(url: str) -> bytes:
    client = _get_image_client()
    for _ in range(MAX_REDIRECTS + 1):
        if not _allowed_image_url(url):  # checked again on every redirect
            raise HTTPException(404, "Picture not available")
        async with client.stream("GET", url) as resp:
            if resp.is_redirect:
                url = urljoin(url, resp.headers.get("location", ""))
                continue
            if resp.status_code == 404:
                raise HTTPException(404, "Picture not available")
            if resp.status_code != 200:
                raise HTTPException(502, "Picture could not be loaded")
            body = bytearray()
            async for chunk in resp.aiter_bytes():
                body += chunk
                if len(body) > settings.max_evidence_image_bytes:
                    raise HTTPException(502, "Picture is too large")
            return bytes(body)
    raise HTTPException(502, "Picture could not be loaded")


@router.get("/tickets/{uid}/images/{index}")
async def ticket_image(uid: str, index: int, request: Request):
    """One of the ticket's own pictures, by its place in `image_urls`."""
    ticket = await _read_ticket(uid, request)
    urls = ticket.get("image_urls")
    if not isinstance(urls, list) or not 0 <= index < len(urls) or not isinstance(urls[index], str):
        raise HTTPException(404, "Picture not available")
    try:
        body = await _download_image(urls[index])
    except (httpx.HTTPError, httpx.InvalidURL) as exc:
        # The address can carry a signed query: log the kind of failure only.
        logger.error("ticket picture failed: %s", type(exc).__name__)
        raise HTTPException(502, "Picture could not be loaded")
    media_type = _image_type(body[:16])
    if media_type is None:
        raise HTTPException(502, "Picture could not be loaded")
    return Response(content=body, media_type=media_type, headers={"Cache-Control": "no-store"})


# ---------------------------------------------------------------- live video


def _sign(payload: str) -> str:
    digest = hmac.new(_LINK_KEY, payload.encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(digest).decode().rstrip("=")


def make_live_token(ref: str, now: float | None = None) -> str:
    expires = int((time.time() if now is None else now) + settings.live_link_seconds)
    payload = f"{ref}.{expires}"
    return f"{payload}.{_sign(payload)}"


def live_seconds_left(token: str) -> float:
    """How long a link still works; 0 when it is forged or too old."""
    return max(0.0, int(token.split(".")[1]) - time.time()) if read_live_token(token) else 0.0


def read_live_token(token: str) -> str | None:
    """The camera the link was made for, or None when it is forged or too old."""
    payload, _, signature = token.rpartition(".")
    if not hmac.compare_digest(_sign(payload).encode(), signature.encode()):
        return None
    ref, _, expires = payload.partition(".")
    return ref if time.time() < int(expires) else None


async def _ws_path(ticket: dict, ref: str, request: Request) -> str | None:
    """City Help's H5player address for the ticket's camera; None means use HLS."""
    if not settings.media_ws_hosts_list or not isinstance(ticket.get("id"), int):
        return None
    try:
        resp = await get_http_client().get(
            f"{settings.city_help_api_url}/api/v1/events/{ticket['id']}/cameras/{ref}/live",
            headers={"Authorization": request.headers["Authorization"]},
            timeout=WS_LINK_SECONDS,
        )
        data = resp.json() if resp.status_code == 200 else {}
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("H5player address failed: %s", type(exc).__name__)
        return None
    url = data.get("url") if isinstance(data, dict) else None
    return url if isinstance(url, str) and WS_PATH.match(url) else None


@router.post("/tickets/{uid}/live")
async def start_live(uid: str, request: Request, response: Response):
    """Two ways to watch the ticket's camera: H5player's socket, and HLS as the fallback.

    The player in the browser (always on iPhone) requests the video without our
    Authorization header, so the links themselves prove that access was checked.
    """
    ticket = await _read_ticket(uid, request)
    ref = str(ticket.get("camera_id") or "")
    if not CAMERA_REF.match(ref):
        raise HTTPException(404, "Live video is not available for this ticket")
    ws_url = await _ws_path(ticket, ref, request)
    token = make_live_token(ref)
    url = f"/api/mobile/live/{token}/stream.m3u8" if settings.live_video_url else None
    if not ws_url and not url:
        raise HTTPException(404, "Live video is not available for this ticket")
    if ws_url:
        # The player opens its sockets itself and cannot add a header, so a cookie shows
        # the relay (live_ws.py) that this browser may watch.
        response.set_cookie(
            LIVE_COOKIE, token, max_age=settings.live_link_seconds,
            httponly=True, secure=settings.cookie_secure, samesite="strict",
        )
    return {"ws_url": ws_url, "url": url, "expires_in": settings.live_link_seconds}


@router.get("/live/{token}/{name}")
async def live_file(token: str, name: str):
    """The playlist or one video segment. The playlist names segments relative to itself."""
    ref = read_live_token(token)
    if ref is None:
        raise HTTPException(403, "This live link has ended")
    if not settings.live_video_url or not LIVE_FILE.match(name):
        raise HTTPException(404, "Not found")
    try:
        resp = await get_http_client().get(
            f"{settings.live_video_url.rstrip('/')}/hls/{quote(ref)}/{name}",
            timeout=LIVE_TIMEOUT_SECONDS,
        )
    except httpx.HTTPError as exc:
        logger.error("live video failed: %s", type(exc).__name__)
        raise HTTPException(502, "Live video is not available right now")
    if resp.status_code == 503:
        raise HTTPException(503, "Too many cameras are being watched right now")
    if resp.status_code == 404:
        raise HTTPException(404, "Not found")
    if resp.status_code != 200:
        raise HTTPException(502, "Live video is not available right now")
    media_type = "application/vnd.apple.mpegurl" if name.endswith(".m3u8") else "video/mp2t"
    return Response(content=resp.content, media_type=media_type, headers={"Cache-Control": "no-store"})
