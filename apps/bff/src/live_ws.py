"""H5player's video sockets, relayed to the camera system's media servers.

The same player and the same two addresses as the City Help web app: `/wss/openUrl/<token>`
carries the video, and the player opens `/media` on the page's own address by itself.

Both need the cookie that Watch Live sets after City Help let the caller open the ticket,
and both close when that link ends. The media server also checks the token in the address,
which City Nexus made for one camera.

A camera's address names the media server that owns it, and most of those cannot be reached
from the city's network. Any media server can play any camera, so the name is ignored and a
reachable one from MEDIA_WS_HOSTS is used.
"""
import asyncio
import logging
import re

import websockets
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from .media import LIVE_COOKIE, live_seconds_left
from .settings import settings

logger = logging.getLogger(__name__)
router = APIRouter()

# The server logs every socket with its full address, which holds the token.
logging.getLogger("uvicorn.error").addFilter(lambda r: "/wss/" not in r.getMessage())

_STREAM = re.compile(r"^(?:@[0-9.]{7,15}/)?(openUrl/[A-Za-z0-9_-]{1,512})$")
CONNECT_SECONDS = 4.0
# One live video uses two sockets. The BFF is one process, so it must not be swamped.
MAX_SOCKETS = 100
_open = 0


async def _connect(path: str, query: str):
    """The first media server that answers, or None."""
    target = f"/{path}?{query}" if query else f"/{path}"
    for host in settings.media_ws_hosts_list:
        try:
            return await websockets.connect(
                f"ws://{host}{target}", open_timeout=CONNECT_SECONDS, close_timeout=2,
                max_size=16 * 1024 * 1024, compression=None,
            )
        except (OSError, TimeoutError, websockets.WebSocketException, ImportError) as exc:
            # The address holds a token: log the server and the kind of failure only.
            logger.warning("media server %s: %s", host, type(exc).__name__)
    return None


async def _relay(ws: WebSocket, path: str) -> None:
    global _open
    seconds = live_seconds_left(ws.cookies.get(LIVE_COOKIE, ""))
    if not seconds or ws.headers.get("origin", "").rstrip("/") not in settings.pwa_origins_list:
        await ws.close(1008)
        return
    if _open >= MAX_SOCKETS:
        await ws.close(1013)
        return
    _open += 1
    upstream = None
    try:
        upstream = await _connect(path, ws.url.query)
        if upstream is None:
            await ws.close(1011)
            return
        await ws.accept()

        async def to_server() -> None:
            while (message := await ws.receive())["type"] != "websocket.disconnect":
                text = message.get("text")
                await upstream.send(text if text is not None else message["bytes"])

        async def to_browser() -> None:
            async for message in upstream:
                await (ws.send_text(message) if isinstance(message, str) else ws.send_bytes(message))

        tasks = [asyncio.create_task(to_server()), asyncio.create_task(to_browser())]
        try:
            await asyncio.wait(tasks, timeout=seconds, return_when=asyncio.FIRST_COMPLETED)
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
        await ws.close()
    except (RuntimeError, WebSocketDisconnect):
        pass  # the browser had already left
    finally:
        _open -= 1
        if upstream is not None:
            try:
                await upstream.close()
            finally:
                # A cancelled relay cannot wait for a polite close: drop the connection.
                upstream.transport.abort()


@router.websocket("/wss/{path:path}")
async def stream_socket(ws: WebSocket, path: str):
    match = _STREAM.match(path)
    if match is None:
        await ws.close(1008)
        return
    await _relay(ws, match.group(1))


@router.websocket("/media")
async def media_socket(ws: WebSocket):
    await _relay(ws, "media")
