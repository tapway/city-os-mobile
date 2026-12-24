"""H5player's sockets, against a real local media server stand-in."""
import asyncio
import threading

import pytest
import websockets
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from src import live_ws, media as media_module
from src.main import app
from src.settings import settings

REF = "0123456789abcdef0123456789abcdef"
ORIGIN = "https://app.example"


@pytest.fixture
def media():
    """Echoes with the path it was asked for; closes on "bye"."""
    loop = asyncio.new_event_loop()
    ready = threading.Event()
    box = {}

    async def talk(ws):
        await ws.send(ws.request.path)
        async for message in ws:
            if message == "bye":
                return
            await ws.send(message)

    async def main():
        box["stop"] = asyncio.Event()
        async with websockets.serve(talk, "127.0.0.1", 0) as server:
            box["port"] = server.sockets[0].getsockname()[1]
            ready.set()
            await box["stop"].wait()

    thread = threading.Thread(target=lambda: loop.run_until_complete(main()))
    thread.start()
    ready.wait(5)
    yield box["port"]
    loop.call_soon_threadsafe(box["stop"].set)
    thread.join(5)
    loop.close()


@pytest.fixture
def client(media, monkeypatch):
    # Port 1 refuses: the first server is down, the second answers.
    monkeypatch.setattr(settings, "media_ws_hosts", f"127.0.0.1:1, 127.0.0.1:{media}")
    monkeypatch.setattr(settings, "pwa_origins", ORIGIN)
    return TestClient(app, headers={"origin": ORIGIN}, cookies={"live_video": media_module.make_live_token(REF)})


@pytest.mark.parametrize("asked, sent", [
    ("/wss/openUrl/tok_1?a=1&b=2", "/openUrl/tok_1?a=1&b=2"),
    ("/wss/@10.1.2.9/openUrl/tok?a=1", "/openUrl/tok?a=1"),  # the named server is not used
    ("/media?version=0.1", "/media?version=0.1"),
])
def test_text_and_video_pass_both_ways_through_a_server_that_answers(client, asked, sent):
    with client.websocket_connect(asked) as ws:
        assert ws.receive_text() == sent
        ws.send_text("play")
        assert ws.receive_text() == "play"
        ws.send_bytes(b"\x00\x01")
        assert ws.receive_bytes() == b"\x00\x01"
    assert live_ws._open == 0


def test_the_browser_is_told_when_the_server_ends_the_stream(client):
    with client.websocket_connect("/wss/openUrl/tok") as ws:
        ws.receive_text()
        ws.send_text("bye")
        with pytest.raises(WebSocketDisconnect):
            ws.receive_text()
    assert live_ws._open == 0


@pytest.mark.parametrize("path", ["/wss/admin", "/wss/openUrl/a/b", "/wss/@evil.example/openUrl/a", "/wss/@1.2.3.4:80/openUrl/a"])
def test_only_stream_addresses_are_relayed(client, path):
    with pytest.raises(WebSocketDisconnect) as e, client.websocket_connect(path):
        pass
    assert e.value.code == 1008


@pytest.mark.parametrize("path", ["/media", "/wss/openUrl/tok"])
@pytest.mark.parametrize("change", [
    {"cookies": {}},
    {"cookies": {"live_video": f"{REF}.9999999999.forged"}},
    {"cookies": {"live_video": "junk"}},
    {"cookies": {"live_video": media_module.make_live_token(REF, now=0)}},
    {"origin": "https://evil.example"},
    {"origin": ""},
])
def test_only_our_app_after_watch_live(client, monkeypatch, path, change):
    async def never(*_):
        raise AssertionError("the media server was asked")
    monkeypatch.setattr(live_ws, "_connect", never)
    if "cookies" in change:
        client.cookies = change["cookies"]
    with pytest.raises(WebSocketDisconnect) as e:
        with client.websocket_connect(path, headers={"origin": change.get("origin", ORIGIN)}):
            pass
    assert e.value.code == 1008
    assert live_ws._open == 0


def test_the_video_ends_with_the_link(client, monkeypatch):
    monkeypatch.setattr(live_ws, "live_seconds_left", lambda _: 0.2)
    with client.websocket_connect("/media") as ws:
        ws.receive_text()
        with pytest.raises(WebSocketDisconnect):
            ws.receive_text()
    assert live_ws._open == 0


def test_no_server_or_too_many_viewers(client, monkeypatch):
    monkeypatch.setattr(live_ws, "MAX_SOCKETS", 0)
    with pytest.raises(WebSocketDisconnect) as e, client.websocket_connect("/media"):
        pass
    assert e.value.code == 1013
    monkeypatch.setattr(live_ws, "MAX_SOCKETS", 10)
    for hosts in ("", "127.0.0.1:1"):
        monkeypatch.setattr(settings, "media_ws_hosts", hosts)
        with pytest.raises(WebSocketDisconnect) as e, client.websocket_connect("/media"):
            pass
        assert e.value.code == 1011
    assert live_ws._open == 0


@pytest.mark.parametrize("fails_at", ["accept", "close"])
async def test_a_browser_that_leaves_early_is_not_an_error(media, monkeypatch, fails_at):
    monkeypatch.setattr(settings, "media_ws_hosts", f"127.0.0.1:{media}")

    monkeypatch.setattr(settings, "pwa_origins", ORIGIN)

    class Gone:
        headers = {"origin": ORIGIN}
        cookies = {"live_video": media_module.make_live_token(REF)}
        url = type("U", (), {"query": ""})
        async def receive(self): return {"type": "websocket.disconnect"}
        async def send_text(self, _): pass
        async def accept(self):
            if fails_at == "accept": raise WebSocketDisconnect(1006)
        async def close(self, code=1000): raise RuntimeError("already closed")

    await live_ws._relay(Gone(), "media")
    assert live_ws._open == 0


async def test_a_cancelled_relay_drops_its_connection(monkeypatch):
    monkeypatch.setattr(settings, "pwa_origins", ORIGIN)
    dropped = []

    class Upstream:
        transport = type("T", (), {"abort": lambda self: dropped.append(True)})()
        def __aiter__(self): return self
        async def __anext__(self): await asyncio.sleep(60)
        async def close(self): raise asyncio.CancelledError

    class Watching:
        headers = {"origin": ORIGIN}
        cookies = {"live_video": media_module.make_live_token(REF)}
        url = type("U", (), {"query": ""})
        async def receive(self): await asyncio.sleep(60)
        async def accept(self): pass

    async def connect(*_): return Upstream()
    monkeypatch.setattr(live_ws, "_connect", connect)
    task = asyncio.create_task(live_ws._relay(Watching(), "media"))
    await asyncio.sleep(0.05)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert dropped == [True]
    assert live_ws._open == 0
