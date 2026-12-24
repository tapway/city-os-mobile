"""Ticket pictures and live video: City Help decides access, and no caller picks an address."""
import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from src import media
from src.main import app
from src.settings import settings

AUTH = {"Authorization": "Bearer t"}
UID = "CH-2026-00001"
REF = "0123456789abcdef0123456789abcdef"
PICTURE = "https://10.1.2.3/ngx/proxy?i=abc"
JPEG = b"\xff\xd8\xff\xe0" + b"0" * 64


@pytest.fixture(autouse=True)
def _configured():
    settings.evidence_image_hosts = "10.1.2.3"
    settings.live_video_url = "http://cam-hls:8080"
    media._image_client = None
    yield
    media._image_client = None


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def h5(monkeypatch):
    monkeypatch.setattr(settings, "media_ws_hosts", "10.1.2.4:559")


def ticket(status=200, **fields):
    return respx.get(f"{settings.city_help_api_url}/api/v1/events/{UID}").mock(
        return_value=httpx.Response(status, json={"ticket_uid": UID, **fields})
    )


def image(client, index=0):
    return client.get(f"/api/mobile/tickets/{UID}/images/{index}", headers=AUTH)


@respx.mock
def test_picture_is_fetched_for_a_caller_who_can_open_the_ticket(client):
    read = ticket(image_urls=[PICTURE])
    # The label is wrong on purpose: the type comes from the bytes.
    respx.get(PICTURE).mock(return_value=httpx.Response(200, content=JPEG, headers={"content-type": "text/html"}))
    resp = image(client)
    assert (resp.status_code, resp.content, resp.headers["content-type"]) == (200, JPEG, "image/jpeg")
    assert resp.headers["cache-control"] == "no-store"
    assert read.calls[0].request.headers["authorization"] == "Bearer t"


@respx.mock
def test_picture_request_never_carries_the_callers_token(client):
    ticket(image_urls=[PICTURE])
    route = respx.get(PICTURE).mock(return_value=httpx.Response(200, content=JPEG))
    image(client)
    assert "authorization" not in route.calls[0].request.headers


@respx.mock
@pytest.mark.parametrize("status", [401, 403, 404])
def test_no_access_to_the_ticket_means_no_picture_and_no_live(client, status):
    ticket(status=status, image_urls=[PICTURE], camera_id=REF)
    route = respx.get(PICTURE)
    assert image(client).status_code == status
    assert client.post(f"/api/mobile/tickets/{UID}/live", headers=AUTH).status_code == status
    assert not route.called


def test_sign_in_is_required(client):
    assert client.get(f"/api/mobile/tickets/{UID}/images/0").status_code == 401
    assert client.post(f"/api/mobile/tickets/{UID}/live").status_code == 401


@respx.mock
@pytest.mark.parametrize(
    "url",
    [
        "https://10.9.9.9/a.jpg",
        "http://169.254.169.254/latest/meta-data",
        "https://10.1.2.3.evil.example/a.jpg",
        "https://10.1.2.3@evil.example/a.jpg",
        "https://10.1.2.3:9000/a.jpg",
        "https://10.1.2.3:bad/a.jpg",
        "file:///etc/passwd",
        "/api/storage/a.jpg",
    ],
)
def test_other_hosts_are_never_fetched(client, url):
    ticket(image_urls=[url])
    assert image(client).status_code == 404
    assert len(respx.calls) == 1  # the ticket read only


@respx.mock
def test_a_redirect_is_followed_on_the_same_host_only(client):
    ticket(image_urls=[PICTURE])
    first = respx.get(PICTURE)
    first.mock(return_value=httpx.Response(301, headers={"location": "/ngx/proxy?i=final"}))
    respx.get("https://10.1.2.3/ngx/proxy?i=final").mock(return_value=httpx.Response(200, content=JPEG))
    assert image(client).status_code == 200

    first.mock(return_value=httpx.Response(302, headers={"location": "http://169.254.169.254/x"}))
    assert image(client).status_code == 404

    first.mock(return_value=httpx.Response(302, headers={"location": PICTURE}))
    assert image(client).status_code == 502  # a loop ends


@respx.mock
def test_not_a_picture_too_large_or_unreachable(client):
    ticket(image_urls=[PICTURE])
    route = respx.get(PICTURE)
    route.mock(return_value=httpx.Response(200, content=b"<html>", headers={"content-type": "image/jpeg"}))
    assert image(client).status_code == 502
    settings.max_evidence_image_bytes = 10
    route.mock(return_value=httpx.Response(200, content=JPEG))
    assert image(client).status_code == 502
    route.mock(side_effect=httpx.ConnectTimeout("x"))
    assert image(client).status_code == 502


@respx.mock
@pytest.mark.parametrize("index", [1, -1])
def test_picture_number_must_exist(client, index):
    ticket(image_urls=[PICTURE])
    assert image(client, index).status_code == 404


@respx.mock
def test_ticket_without_pictures(client):
    ticket(image_urls=None)
    assert image(client).status_code == 404


def start(client):
    return client.post(f"/api/mobile/tickets/{UID}/live", headers=AUTH)


@respx.mock
def test_live_link_plays_without_a_header(client):
    ticket(camera_id=REF)
    url = start(client).json()["url"]
    respx.get(f"http://cam-hls:8080/hls/{REF}/stream.m3u8").mock(return_value=httpx.Response(200, text="#EXTM3U\nseg12.ts\n"))
    respx.get(f"http://cam-hls:8080/hls/{REF}/seg12.ts").mock(return_value=httpx.Response(200, content=b"G" * 188))
    playlist = client.get(url)
    assert playlist.status_code == 200
    assert playlist.headers["content-type"].startswith("application/vnd.apple.mpegurl")
    segment = client.get(url.replace("stream.m3u8", "seg12.ts"))
    assert (segment.status_code, segment.headers["content-type"]) == (200, "video/mp2t")


@respx.mock
def test_live_link_cannot_be_changed_or_reused_after_it_ends(client):
    ticket(camera_id=REF)
    token = start(client).json()["url"].split("/")[4]
    ref, expires, signature = token.split(".")
    for bad in (
        f"{'f' * 32}.{expires}.{signature}",
        f"{ref}.{int(expires) + 999}.{signature}",
        f"{ref}.{expires}.",
        "junk",
        media.make_live_token(REF, now=0),
    ):
        assert client.get(f"/api/mobile/live/{bad}/stream.m3u8").status_code == 403
    assert client.get(f"/api/mobile/live/{token}/other.txt").status_code == 404
    assert len(respx.calls) == 1  # the video service was never asked


@respx.mock
@pytest.mark.parametrize("camera_id", [None, "", "C177", "../../healthz"])
def test_no_live_without_a_camera_reference(client, camera_id):
    ticket(camera_id=camera_id)
    assert start(client).status_code == 404


@respx.mock
def test_live_is_off_when_not_configured(client):
    settings.live_video_url = ""
    ticket(camera_id=REF)
    assert start(client).status_code == 404


@respx.mock
@pytest.mark.parametrize("upstream, expected", [(503, 503), (404, 404), (502, 502), (500, 502)])
def test_live_failures_keep_their_meaning(client, upstream, expected):
    respx.get(f"http://cam-hls:8080/hls/{REF}/stream.m3u8").mock(return_value=httpx.Response(upstream))
    assert client.get(f"/api/mobile/live/{media.make_live_token(REF)}/stream.m3u8").status_code == expected


def ws_address(ref=REF, **response):
    return respx.get(f"{settings.city_help_api_url}/api/v1/events/7/cameras/{ref}/live").mock(**response)


@respx.mock
def test_h5player_address_comes_from_city_help_with_hls_beside_it(client, h5):
    ticket(id=7, camera_id=REF)
    path = "/wss/@10.1.2.9/openUrl/AbC123?token=x"
    ask = ws_address(return_value=httpx.Response(200, json={"url": path, "protocol": "ws"}))
    resp = start(client)
    body = resp.json()
    assert body["ws_url"] == path
    cookie = resp.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie and "max-age=600" in cookie
    assert media.live_seconds_left(resp.cookies["live_video"]) > 590
    assert body["url"].endswith("/stream.m3u8")
    assert ask.calls[0].request.headers["authorization"] == "Bearer t"
    settings.live_video_url = ""
    assert start(client).json()["url"] is None  # H5player alone is enough


@respx.mock
@pytest.mark.parametrize("answer", [
    {"return_value": httpx.Response(404)},
    {"return_value": httpx.Response(200, text="not json")},
    {"return_value": httpx.Response(200, json={"url": "/stream/hls/x/stream.m3u8"})},
    {"return_value": httpx.Response(200, json={"url": "wss://evil.example/openUrl/x"})},
    {"return_value": httpx.Response(200, json={"url": "/wss/../media"})},
    {"side_effect": httpx.ReadTimeout("slow")},
])
def test_without_a_good_h5player_address_hls_is_left(client, h5, answer):
    ticket(id=7, camera_id=REF)
    ws_address(**answer)
    body = start(client).json()
    assert body["ws_url"] is None
    assert body["url"].endswith("/stream.m3u8")


@respx.mock
def test_h5player_is_off_when_not_configured(client):
    ticket(id=7, camera_id=REF)
    resp = start(client)
    assert resp.json()["ws_url"] is None and "set-cookie" not in resp.headers
    assert len(respx.calls) == 1  # City Help was not asked for an address
