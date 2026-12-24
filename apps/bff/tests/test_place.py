"""A ticket's camera and road, from City Nexus's camera list."""
import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from src.main import app
from src.place import split_name
from src.settings import settings

AUTH = {"Authorization": "Bearer t"}
UID = "CH-2026-00001"
REF = "0123456789abcdef0123456789abcdef"
LIST = "http://nexus:8080/ngsi-ld/v1/entities"
CAMERA = f"{LIST}/urn:ngsi-ld:Camera:hcm-artemis-{REF}"


@pytest.fixture(autouse=True)
def _configured(monkeypatch):
    monkeypatch.setattr(settings, "camera_directory_url", "http://nexus:8080/ngsi-ld/v1")


@pytest.fixture
def client():
    return TestClient(app)


def ticket(status=200, **fields):
    return respx.get(f"{settings.city_help_api_url}/api/v1/events/{UID}").mock(
        return_value=httpx.Response(status, json={"ticket_uid": UID, "lat": 3.1, "lng": 101.7, **fields})
    )


def camera(name, lng=101.7, lat=3.1):
    return {"ngsi-ld:name": name, "location": {"type": "Point", "coordinates": [lng, lat]}}


def place(client):
    return client.get(f"/api/mobile/tickets/{UID}/place", headers=AUTH)


@pytest.mark.parametrize("name, expected", [
    ("C026 JALAN GOMBAK", ("C026", "Jalan Gombak")),
    (" A002F JALAN PAHANG (HKL) ", ("A002F", "Jalan Pahang (HKL)")),
    ("ROL44", ("ROL44", None)),
    ("JALAN GOMBAK", ("JALAN GOMBAK", None)),
    (REF, (None, None)),
    ("", (None, None)),
])
def test_split_name(name, expected):
    assert split_name(name) == expected


@respx.mock
def test_the_tickets_own_camera_names_the_road(client):
    ticket(camera_id=REF)
    read = respx.get(CAMERA).mock(return_value=httpx.Response(200, json=camera("C026 JALAN GOMBAK")))
    resp = place(client)
    assert (resp.status_code, resp.json()) == (200, {"camera": "C026", "road": "Jalan Gombak", "near": False})
    assert "authorization" not in read.calls[0].request.headers


@respx.mock
@pytest.mark.parametrize("own, code", [(httpx.Response(404), None), (httpx.Response(200, json=camera("ROL44")), "ROL44")])
def test_otherwise_the_closest_named_camera_does(client, own, code):
    ticket(camera_id=REF)
    respx.get(CAMERA).mock(return_value=own)
    near = respx.get(LIST).mock(return_value=httpx.Response(200, json=[
        camera("C2 JALAN FAR", lat=3.1005), camera("ROL45"), camera("C1 JALAN RAJA", lat=3.1001),
    ]))
    assert place(client).json() == {"camera": code, "road": "Jalan Raja", "near": True}
    params = near.calls[0].request.url.params
    assert (params["georel"], params["coordinates"]) == ("near;maxDistance==100", "[101.7,3.1]")


@respx.mock
def test_a_ticket_without_a_camera_uses_its_position(client):
    ticket(camera_id=None)
    respx.get(LIST).mock(return_value=httpx.Response(200, json=[camera("C1 JALAN RAJA")]))
    assert place(client).json() == {"camera": None, "road": "Jalan Raja", "near": True}


@respx.mock
def test_nothing_near_or_no_position(client):
    ticket(camera_id=None)
    respx.get(LIST).mock(return_value=httpx.Response(200, json=[camera("C1 JALAN FAR", lat=3.2)]))
    assert place(client).json() == {"camera": None, "road": None, "near": False}
    ticket(camera_id=None, lat=None, lng=None)
    assert place(client).json()["road"] is None


@respx.mock
def test_the_camera_code_survives_a_failed_road_lookup(client):
    ticket(camera_id=REF)
    respx.get(CAMERA).mock(return_value=httpx.Response(200, json=camera("ROL44")))
    respx.get(LIST).mock(side_effect=httpx.ReadTimeout("x"))
    assert place(client).json() == {"camera": "ROL44", "road": None, "near": False}


@respx.mock
def test_camera_list_down_or_not_configured(client, monkeypatch):
    ticket(camera_id=REF)
    respx.get(CAMERA).mock(return_value=httpx.Response(500))
    assert place(client).status_code == 502
    monkeypatch.setattr(settings, "camera_directory_url", "")
    assert place(client).status_code == 404


@respx.mock
@pytest.mark.parametrize("status", [401, 403, 404])
def test_no_access_to_the_ticket_means_no_place(client, status):
    ticket(status=status, camera_id=REF)
    assert place(client).status_code == status
    assert len(respx.calls) == 1
