"""The limiter itself, and proof it is wired to the endpoints that need it."""
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from src.main import app
from src.settings import settings
from src.ratelimit import rate_limit, reset_rate_limits

client = TestClient(app)


class FakeRequest:
    """Just enough of a Request for the dependency: headers + client."""

    def __init__(self, ip: str, forwarded: str | None = None):
        self.headers = {"x-forwarded-for": forwarded} if forwarded else {}
        self.client = type("C", (), {"host": ip})()


@pytest.mark.asyncio
async def test_limiter_allows_up_to_the_limit_then_refuses():
    dep = rate_limit("unit", limit=3, window_seconds=60)
    for _ in range(3):
        await dep(FakeRequest("10.0.0.1"))

    with pytest.raises(HTTPException) as exc:
        await dep(FakeRequest("10.0.0.1"))
    assert exc.value.status_code == 429
    assert exc.value.headers["Retry-After"]


@pytest.mark.asyncio
async def test_limiter_counts_each_client_separately():
    """One noisy officer must not lock out the rest of the shift."""
    dep = rate_limit("unit2", limit=2, window_seconds=60)
    await dep(FakeRequest("10.0.0.1"))
    await dep(FakeRequest("10.0.0.1"))
    await dep(FakeRequest("10.0.0.2"))  # a different caller still gets through


@pytest.mark.asyncio
async def test_limiter_honours_the_forwarded_client():
    """Behind the proxy every request shares the proxy's socket address, so the
    forwarded address is what actually identifies the caller."""
    dep = rate_limit("unit3", limit=1, window_seconds=60)
    await dep(FakeRequest("172.18.0.5", forwarded="203.0.113.9"))
    await dep(FakeRequest("172.18.0.5", forwarded="203.0.113.10"))


@pytest.mark.asyncio
async def test_a_forged_forwarded_address_does_not_buy_a_new_bucket():
    """The proxy appends the real caller to whatever the client sent, so the caller
    is the last entry, not the first one the client chose."""
    dep = rate_limit("unit4", limit=1, window_seconds=60)
    await dep(FakeRequest("172.18.0.5", forwarded="198.51.100.1, 203.0.113.9"))
    with pytest.raises(HTTPException) as exc:
        await dep(FakeRequest("172.18.0.5", forwarded="198.51.100.2, 203.0.113.9"))
    assert exc.value.status_code == 429


@pytest.mark.asyncio
async def test_two_proxies_in_front_means_the_second_from_last_entry():
    dep = rate_limit("unit5", limit=1, window_seconds=60)
    settings.trusted_proxy_hops = 2
    try:
        await dep(FakeRequest("172.18.0.5", forwarded="198.51.100.1, 203.0.113.9, 10.0.0.7"))
        with pytest.raises(HTTPException):
            await dep(FakeRequest("172.18.0.5", forwarded="198.51.100.2, 203.0.113.9, 10.0.0.7"))
    finally:
        settings.trusted_proxy_hops = 1


@pytest.mark.asyncio
async def test_an_unusable_header_shares_one_bucket_even_if_the_socket_address_differs():
    """uvicorn, run with --forwarded-allow-ips "*", rewrites the socket address from the
    first header entry, which the client chose. So once a header is present and cannot be
    trusted, the socket address cannot be either: everyone in that state shares one bucket."""
    dep = rate_limit("unit8", limit=1, window_seconds=60)
    settings.trusted_proxy_hops = 0
    try:
        await dep(FakeRequest("198.51.100.1", forwarded="198.51.100.1"))
        with pytest.raises(HTTPException):
            await dep(FakeRequest("198.51.100.2", forwarded="198.51.100.2"))
    finally:
        settings.trusted_proxy_hops = 1


@pytest.mark.asyncio
async def test_no_trusted_proxy_ignores_the_header_entirely():
    dep = rate_limit("unit6", limit=1, window_seconds=60)
    settings.trusted_proxy_hops = 0
    try:
        await dep(FakeRequest("10.0.0.1", forwarded="198.51.100.1"))
        with pytest.raises(HTTPException):
            await dep(FakeRequest("10.0.0.1", forwarded="198.51.100.2"))
    finally:
        settings.trusted_proxy_hops = 1


@pytest.mark.asyncio
async def test_a_header_shorter_than_the_proxy_count_uses_the_shared_untrusted_header_bucket():
    dep = rate_limit("unit7", limit=1, window_seconds=60)
    settings.trusted_proxy_hops = 3
    try:
        await dep(FakeRequest("10.0.0.1", forwarded="198.51.100.1"))
        with pytest.raises(HTTPException):
            await dep(FakeRequest("10.0.0.2", forwarded="198.51.100.2"))
    finally:
        settings.trusted_proxy_hops = 1


def test_login_is_rate_limited():
    """The wiring, not just the helper: /auth/login must actually 429.

    Login does a Keycloak round trip on every call and is reachable without a
    session, so an unbounded endpoint here is a free amplifier. The limit is read
    from settings so this test does not nail an operator-tunable number into the
    code.
    """
    limit = settings.rate_limit_login_per_minute
    reset_rate_limits()
    statuses = [client.get("/auth/login", follow_redirects=False).status_code for _ in range(limit + 2)]
    assert 429 not in statuses[:limit], f"the limiter fired too early: {statuses}"
    assert statuses[limit] == 429, f"no 429 after {limit} requests: {statuses}"
    resp = client.get("/auth/login", follow_redirects=False)
    assert resp.headers.get("Retry-After")
    reset_rate_limits()


def test_the_login_limit_leaves_room_for_a_shared_office_address():
    """Everyone behind one NAT shares a bucket.

    A limit low enough that a shift of officers signing in trips it would lock
    the whole office out of the app — the guard must not be the outage.
    """
    assert settings.rate_limit_login_per_minute >= 20
