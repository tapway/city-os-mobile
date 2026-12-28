"""Own-name read and update through the Keycloak Account REST API.

The BFF forwards the user's own Bearer token; no admin credential is involved.
"""
import base64
import json

import httpx
import respx
from fastapi.testclient import TestClient

from src.main import app
from src.settings import settings

def token(claims: dict) -> str:
    body = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip("=")
    return f"e30.{body}.sig"


USER_TOKEN = token({"aud": ["city-help", "account"], "sub": "u1"})
AUTH = {"Authorization": f"Bearer {USER_TOKEN}"}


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
    assert route.calls.last.request.headers["Authorization"] == f"Bearer {USER_TOKEN}"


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
    assert post.calls.last.request.headers["Authorization"] == f"Bearer {USER_TOKEN}"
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


def test_token_without_the_account_audience_is_refused_before_keycloak():
    """Keycloak answers 401 for it, which the app would show as an expired session."""
    with respx.mock(assert_all_called=False) as router:  # own router: a tripwire, not a requirement
        called = router.route(url__startswith=account_url()).mock(return_value=httpx.Response(401))
        client = TestClient(app)
        for aud in ("city-help", ["city-help"], None):
            headers = {"Authorization": f"Bearer {token({'aud': aud, 'sub': 'u1'})}"}
            assert client.get("/auth/account/name", headers=headers).status_code == 403
            assert client.put("/auth/account/name", headers=headers, json={"firstName": "A", "lastName": "B"}).status_code == 403
        assert not called.called


@respx.mock
def test_single_string_account_audience_is_accepted():
    respx.get(account_url()).mock(return_value=httpx.Response(200, json=KC_ACCOUNT))
    headers = {"Authorization": f"Bearer {token({'aud': 'account'})}"}
    assert TestClient(app).get("/auth/account/name", headers=headers).status_code == 200


SIGN_OUT = "/auth/account/sign-out-everywhere"


@respx.mock
def test_sign_out_everywhere_ends_every_session_and_clears_cookies():
    route = respx.delete(f"{account_url()}/sessions").mock(return_value=httpx.Response(204))
    client = TestClient(app)
    client.cookies.set("refresh_token", "rt")
    client.cookies.set("session_user", json.dumps({"sub": "u1", "username": "aina", "name": "A", "roles": []}))
    res = client.post(SIGN_OUT, headers=AUTH)
    assert res.status_code == 200
    # current=true: this phone's session too, not only the others.
    assert route.calls.last.request.url.params["current"] == "true"
    assert route.calls.last.request.headers["Authorization"] == f"Bearer {USER_TOKEN}"
    cleared = " ".join(res.headers.get_list("set-cookie"))
    assert 'refresh_token=""' in cleared and 'session_user=""' in cleared and "Max-Age=0" in cleared


def test_sign_out_everywhere_needs_the_account_audience():
    headers = {"Authorization": f"Bearer {token({'aud': 'city-help'})}"}
    assert TestClient(app).post(SIGN_OUT, headers=headers).status_code == 403
    assert TestClient(app).post(SIGN_OUT).status_code == 401


@respx.mock
def test_sign_out_everywhere_keeps_the_session_when_keycloak_refuses():
    respx.delete(f"{account_url()}/sessions").mock(return_value=httpx.Response(403))
    client = TestClient(app)
    client.cookies.set("refresh_token", "rt")
    assert client.post(SIGN_OUT, headers=AUTH).status_code == 403
    assert client.cookies.get("refresh_token") == "rt"


PHONE = "/auth/account/phone"
WITH_PHONE = {**KC_ACCOUNT, "attributes": {"department": ["roads"], "phoneNumber": ["+60123456789"]}}


@respx.mock
def test_get_phone_returns_the_saved_number_or_empty():
    respx.get(account_url()).mock(side_effect=[httpx.Response(200, json=WITH_PHONE), httpx.Response(200, json=KC_ACCOUNT)])
    client = TestClient(app)
    assert client.get(PHONE, headers=AUTH).json() == {"phoneNumber": "+60123456789"}
    assert client.get(PHONE, headers=AUTH).json() == {"phoneNumber": ""}


@respx.mock
def test_update_phone_saves_malaysian_numbers_in_one_form():
    respx.get(account_url()).mock(return_value=httpx.Response(200, json=KC_ACCOUNT))
    post = respx.post(account_url()).mock(return_value=httpx.Response(204))
    client = TestClient(app)
    for typed, saved in (
        ("012-345 6789", "+60123456789"),
        ("+60 12-345 6789", "+60123456789"),
        ("60123456789", "+60123456789"),
        ("(03) 1234.5678", "+60312345678"),
        ("011-2345 6789", "+601123456789"),
    ):
        res = client.put(PHONE, headers=AUTH, json={"phoneNumber": typed})
        assert res.status_code == 200, typed
        assert res.json() == {"phoneNumber": saved}
        sent = json.loads(post.calls.last.request.content)
        # Everything else on the account goes back unchanged: a missing attribute is cleared by Keycloak.
        assert sent == {**KC_ACCOUNT, "attributes": {"department": ["roads"], "phoneNumber": [saved]}}


@respx.mock
def test_empty_phone_clears_the_number():
    respx.get(account_url()).mock(return_value=httpx.Response(200, json=WITH_PHONE))
    post = respx.post(account_url()).mock(return_value=httpx.Response(204))
    res = TestClient(app).put(PHONE, headers=AUTH, json={"phoneNumber": "  "})
    assert res.json() == {"phoneNumber": ""}
    assert json.loads(post.calls.last.request.content)["attributes"] == {"department": ["roads"], "phoneNumber": []}


def test_update_phone_rejects_other_numbers_without_calling_keycloak():
    with respx.mock(assert_all_called=False) as router:
        called = router.route(url__startswith=account_url()).mock(return_value=httpx.Response(200, json=KC_ACCOUNT))
        client = TestClient(app)
        for body in (
            {"phoneNumber": "+65 9123 4567"},
            {"phoneNumber": "12345"},
            {"phoneNumber": "012-345 67890 12"},
            {"phoneNumber": "0123abc456"},
            {"phoneNumber": 123456789},
            {},
            ["0123456789"],
        ):
            assert client.put(PHONE, headers=AUTH, json=body).status_code == 422, body
        assert not called.called


@respx.mock
def test_keycloak_rejecting_the_phone_says_so():
    respx.get(account_url()).mock(return_value=httpx.Response(200, json=KC_ACCOUNT))
    respx.post(account_url()).mock(return_value=httpx.Response(400, json={"field": "phoneNumber"}))
    res = TestClient(app).put(PHONE, headers=AUTH, json={"phoneNumber": "0123456789"})
    assert res.status_code == 422
    assert "phone" in res.json()["detail"].lower()


def test_phone_needs_the_account_audience():
    headers = {"Authorization": f"Bearer {token({'aud': 'city-help'})}"}
    assert TestClient(app).get(PHONE, headers=headers).status_code == 403
    assert TestClient(app).put(PHONE, json={"phoneNumber": "0123456789"}).status_code == 401


@respx.mock
def test_name_save_keeps_the_phone_number():
    respx.get(account_url()).mock(return_value=httpx.Response(200, json=WITH_PHONE))
    post = respx.post(account_url()).mock(return_value=httpx.Response(204))
    TestClient(app).put("/auth/account/name", headers=AUTH, json={"firstName": "Aina", "lastName": "New"})
    assert json.loads(post.calls.last.request.content)["attributes"]["phoneNumber"] == ["+60123456789"]
