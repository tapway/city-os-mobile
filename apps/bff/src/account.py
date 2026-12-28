"""The signed-in user's own account, through the Keycloak Account REST API.

The PWA cannot reach Keycloak (no NetBird on the phone), so the BFF forwards
the user's own Bearer token to `{realm}/account`. No admin credential is used:
Keycloak only lets the token's owner change their own account, and only when
the token carries the account client's `manage-account` role.
"""
import base64
import json
import logging
import re

import httpx
from fastapi import APIRouter, HTTPException, Request, Response

from .auth import SESSION_USER_COOKIE, signed_out_response
from .proxy import get_http_client
from .settings import settings

logger = logging.getLogger(__name__)
router = APIRouter()

# Keycloak's User Profile allows 255; a name on a phone screen needs far less.
MAX_NAME_LENGTH = 100

# Malaysian numbers only, saved as +60 then 8 to 10 digits; the realm User Profile checks the same (city-guard#101).
PHONE_PATTERN = re.compile(r"\+60[1-9][0-9]{7,9}")


def _audience(token: str) -> list:
    """The token's `aud`, read without verifying: Keycloak verifies it next."""
    try:
        payload = token.split(".")[1]
        aud = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))).get("aud")
    except Exception:
        return []
    return aud if isinstance(aud, list) else [aud]


def _bearer(request: Request) -> dict:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise HTTPException(401, "Missing Bearer token — please log in")
    # Keycloak answers 401 for a token without the `account` audience, which the
    # app would take for an expired session. The realm adds it only once the
    # mobile client may use the account roles (city-guard#99).
    if "account" not in _audience(auth.removeprefix("Bearer ")):
        raise HTTPException(403, "Your account may not be changed from the app")
    return {"Authorization": auth, "Accept": "application/json"}


async def _keycloak(
    method: str, headers: dict, body: dict | None = None, path: str = "", params: dict | None = None,
    rejected: str = "Keycloak rejected the name",
) -> httpx.Response:
    try:
        resp = await get_http_client().request(
            method, f"{settings.keycloak_url}/account{path}", headers=headers, json=body, params=params,
            timeout=settings.proxy_timeout_seconds,
        )
    except httpx.HTTPError as exc:
        logger.error("Account API unreachable: %s", exc)
        raise HTTPException(503, "Account service unavailable - please retry")
    if resp.status_code == 401:
        raise HTTPException(401, "Session expired")
    if resp.status_code == 403:
        raise HTTPException(403, "Your account may not be changed from the app")
    if resp.status_code == 400:
        raise HTTPException(422, rejected)
    if resp.status_code >= 300:
        logger.error("Account API returned %s", resp.status_code)
        raise HTTPException(502, "Account service error")
    return resp


def _clean(value: object) -> str:
    if not isinstance(value, str):
        raise HTTPException(422, "First and last name are required")
    value = value.strip()
    if not value or len(value) > MAX_NAME_LENGTH or any(c < " " for c in value):
        raise HTTPException(422, f"Names must be 1 to {MAX_NAME_LENGTH} characters on one line")
    return value


@router.get("/name")
async def get_name(request: Request):
    account = (await _keycloak("GET", _bearer(request))).json()
    return {"firstName": account.get("firstName") or "", "lastName": account.get("lastName") or ""}


@router.put("/name")
async def update_name(request: Request):
    headers = _bearer(request)
    try:
        payload = await request.json()
    except ValueError:
        raise HTTPException(422, "First and last name are required")
    if not isinstance(payload, dict):
        raise HTTPException(422, "First and last name are required")
    first, last = _clean(payload.get("firstName")), _clean(payload.get("lastName"))

    # Send the whole account back: a partial body can clear the fields it leaves out.
    account = (await _keycloak("GET", headers)).json()
    await _keycloak("POST", headers, {**account, "firstName": first, "lastName": last})

    response = Response(
        content=json.dumps({"firstName": first, "lastName": last}),
        media_type="application/json",
    )
    # Keep /auth/me in step until the next token refresh brings the new name.
    try:
        identity = json.loads(request.cookies.get(SESSION_USER_COOKIE) or "")
    except ValueError:
        identity = None
    if isinstance(identity, dict):
        response.set_cookie(
            key=SESSION_USER_COOKIE,
            value=json.dumps({**identity, "name": f"{first} {last}"}),
            httponly=True,
            max_age=settings.refresh_token_ttl_hours * 3600,
            samesite="lax",
            secure=settings.cookie_secure,
            path="/",
        )
    return response


def _phone(value: object) -> str:
    """Normalise a typed Malaysian number to +60...; an empty value clears it."""
    if not isinstance(value, str):
        raise HTTPException(422, "Phone number is required")
    digits = re.sub(r"[\s\-.()]", "", value)
    if not digits:
        return ""
    if digits.startswith("0"):
        digits = "+60" + digits[1:]
    elif digits.startswith("60"):
        digits = "+" + digits
    if not PHONE_PATTERN.fullmatch(digits):
        raise HTTPException(422, "Use a Malaysian number, such as 012-345 6789")
    return digits


@router.get("/phone")
async def get_phone(request: Request):
    account = (await _keycloak("GET", _bearer(request))).json()
    return {"phoneNumber": ((account.get("attributes") or {}).get("phoneNumber") or [""])[0]}


@router.put("/phone")
async def update_phone(request: Request):
    headers = _bearer(request)
    try:
        payload = await request.json()
    except ValueError:
        raise HTTPException(422, "Phone number is required")
    if not isinstance(payload, dict):
        raise HTTPException(422, "Phone number is required")
    phone = _phone(payload.get("phoneNumber"))

    # Send the whole account back: Keycloak clears any attribute the body leaves out.
    account = (await _keycloak("GET", headers)).json()
    attributes = {**(account.get("attributes") or {}), "phoneNumber": [phone] if phone else []}
    await _keycloak("POST", headers, {**account, "attributes": attributes}, rejected="Keycloak rejected the phone number")
    return {"phoneNumber": phone}


@router.post("/sign-out-everywhere")
async def sign_out_everywhere(request: Request):
    """End every session of this user, this phone's included (`current=true`), then clear this
    phone's cookies. Other devices fail their next token refresh and go to the sign-in screen;
    an access token they already hold works until it expires (minutes)."""
    await _keycloak("DELETE", _bearer(request), path="/sessions", params={"current": "true"})
    return signed_out_response()
