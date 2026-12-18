"""Own-name read and update through the Keycloak Account REST API.

The BFF forwards the user's own Bearer token; no admin credential is involved.
"""
import json

import httpx
import respx
from fastapi.testclient import TestClient

from src.main import app
from src.settings import settings

AUTH = {"Authorization": "Bearer user-token"}


def account_url() -> str:
    return f"{settings.keycloak_url}/account"


KC_ACCOUNT = {
    "id": "u1",
    "username": "aina",
    "email": "aina@example.my",
    "firstName": "Aina",
    "lastName": "Old",
    "attributes": {"department": ["roads"]},
}


def test_name_needs_a_bearer_token():
    client = TestClient(app)
    assert client.get("/auth/account/name").status_code == 401
    assert client.put("/auth/account/name", json={"firstName": "A", "lastName": "B"}).status_code == 401


@respx.mock
def test_get_name_returns_only_the_name_fields():
    route = respx.get(account_url()).mock(return_value=httpx.Response(200, json=KC_ACCOUNT))
    res = TestClient(app).get("/auth/account/name", headers=AUTH)
    assert res.status_code == 200
    assert res.json() == {"firstName": "Aina", "lastName": "Old"}
    assert route.calls.last.request.headers["Authorization"] == "Bearer user-token"


@respx.mock
def test_update_keeps_the_rest_of_the_account_and_trims():
    respx.get(account_url()).mock(return_value=httpx.Response(200, json=KC_ACCOUNT))
    post = respx.post(account_url()).mock(return_value=httpx.Response(204))
    client = TestClient(app)
    client.cookies.set("session_user", json.dumps({"sub": "u1", "username": "aina", "name": "Aina Old", "roles": []}))
    res = client.put("/auth/account/name", headers=AUTH, json={"firstName": "  Aina ", "lastName": " New "})
    assert res.status_code == 200
    assert res.json() == {"firstName": "Aina", "lastName": "New"}
    sent = json.loads(post.calls.last.request.content)
    assert sent == {**KC_ACCOUNT, "firstName": "Aina", "lastName": "New"}
    assert post.calls.last.request.headers["Authorization"] == "Bearer user-token"
    # /auth/me shows the new name straight away, before the next token refresh.
    assert client.get("/auth/me").json()["name"] == "Aina New"


def test_update_rejects_bad_names_without_calling_keycloak():
    client = TestClient(app)
    for body in (
        {"firstName": "", "lastName": "B"},
        {"firstName": "A", "lastName": "   "},
        {"firstName": "A"},
        {"firstName": 1, "lastName": "B"},
        {"firstName": "A" * 101, "lastName": "B"},
        {"firstName": "A\nB", "lastName": "C"},
        ["A", "B"],
    ):
        res = client.put("/auth/account/name", headers=AUTH, json=body)
        assert res.status_code == 422, body


@respx.mock
def test_keycloak_refusal_is_passed_on_plainly():
    respx.get(account_url()).mock(return_value=httpx.Response(200, json=KC_ACCOUNT))
    respx.post(account_url()).mock(return_value=httpx.Response(403))
    res = TestClient(app).put("/auth/account/name", headers=AUTH, json={"firstName": "A", "lastName": "B"})
    assert res.status_code == 403


@respx.mock
def test_expired_token_gives_401_so_the_app_refreshes():
    respx.get(account_url()).mock(return_value=httpx.Response(401))
    assert TestClient(app).get("/auth/account/name", headers=AUTH).status_code == 401


@respx.mock
def test_keycloak_down_gives_503():
    respx.get(account_url()).mock(side_effect=httpx.ConnectError("down"))
    assert TestClient(app).get("/auth/account/name", headers=AUTH).status_code == 503
