import gzip
import json

import pytest
from fastapi.testclient import TestClient

from app import main

from .builders import LISBON, PORTO, activity, android, visit

URL = "/api/v1/replays"


@pytest.fixture(scope="module")
def client():
    with TestClient(main.app) as c:
        yield c


@pytest.fixture
def body():
    return json.dumps(
        android(visit(0, 60, LISBON), activity(60, 240, LISBON, PORTO, "IN_TRAIN", 313_000))
    ).encode()


def test_health(client):
    assert client.get("/healthz").json() == {"status": "ok"}


@pytest.mark.parametrize("zipped", [True, False])
def test_convert(client, body, zipped):
    headers = {"Content-Encoding": "gzip"} if zipped else {}
    r = client.post(URL, content=gzip.compress(body) if zipped else body, headers=headers)
    assert r.status_code == 200
    replay = r.json()
    assert replay["source"] == "android"
    assert replay["points"][0][:3] == [3600, 38.7223, -9.1393]
    main.Replay.model_validate(replay)


@pytest.mark.parametrize(
    ("content", "headers", "status", "code"),
    [
        (b'{"semanticSegments": [', {}, 422, "invalid_json"),
        (b"{}", {}, 422, "unrecognised_format"),
        (b"not gzip", {"Content-Encoding": "gzip"}, 422, "invalid_gzip"),
        (gzip.compress(b"{}" * 99)[:-9], {"Content-Encoding": "gzip"}, 422, "invalid_gzip"),
        (b"{}", {"Content-Encoding": "br"}, 415, "bad_encoding"),
    ],
)
def test_bad_uploads(client, content, headers, status, code):
    r = client.post(URL, content=content, headers=headers)
    assert (r.status_code, r.json()["error"]["code"]) == (status, code)


def test_zip_bomb_is_refused(client, monkeypatch):
    monkeypatch.setattr(main.settings, "max_unpacked_mb", 1)
    bomb = gzip.compress(b" " * 20 * main.MB)
    r = client.post(URL, content=bomb, headers={"Content-Encoding": "gzip"})
    assert r.status_code == 413


def test_cors_allows_the_frontend_to_send_gzip(client):
    r = client.options(
        URL,
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,content-encoding",
        },
    )
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == "http://localhost:3000"
