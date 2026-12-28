import fakeredis
import pytest
from fastapi.testclient import TestClient
from redis.exceptions import ConnectionError

from app import main
from app.rooms import MAX_PEOPLE, ROOM_SECONDS, MemoryStore, RedisStore

URL = "/api/v1/rooms"
SECRET = bytes(range(256)) * 4  # what an encrypted map looks like from here


@pytest.fixture(params=["memory", "redis"])
def client(request):
    with TestClient(main.app) as c:
        fake = fakeredis.FakeAsyncRedis()
        main.app.state.rooms = MemoryStore() if request.param == "memory" else RedisStore(fake)
        yield c


@pytest.fixture
def room(client):
    r = client.post(URL)
    assert r.status_code == 201
    return r.json()


def join(client, room, data=SECRET):
    return client.post(f"{URL}/{room['id']}/people", content=data)


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def people(client, room):
    return client.get(f"{URL}/{room['id']}").json()["people"]


def test_friends_join_and_get_each_others_maps_back_untouched(client, room):
    assert people(client, room) == []
    joined = [join(client, room, SECRET + bytes([i])).json()["id"] for i in range(3)]
    assert people(client, room) == joined
    for i, person in enumerate(joined):
        r = client.get(f"{URL}/{room['id']}/people/{person}")
        assert r.content == SECRET + bytes([i])
        assert r.headers["cache-control"] == "no-store"


def test_looking_never_gives_away_a_token(client, room):
    me = join(client, room).json()
    seen = client.get(f"{URL}/{room['id']}").text
    assert me["token"] not in seen
    assert room["token"] not in seen
    assert "owner" not in seen


def test_a_room_fills_up(client, room):
    for _ in range(MAX_PEOPLE):
        assert join(client, room).status_code == 201
    r = join(client, room)
    assert (r.status_code, r.json()["error"]["code"]) == (409, "room_full")
    assert len(people(client, room)) == MAX_PEOPLE


def test_people_can_only_remove_themselves(client, room):
    a, b = join(client, room).json(), join(client, room).json()
    path = f"{URL}/{room['id']}/people/{b['id']}"
    for headers in ({}, auth(""), auth("wrong"), auth(a["token"])):
        assert client.delete(path, headers=headers).status_code == 403
    assert client.delete(path, headers=auth(b["token"])).status_code == 204
    assert people(client, room) == [a["id"]]
    assert client.get(path).status_code == 404


def test_whoever_made_the_room_can_remove_people_and_close_it(client, room):
    a, b = join(client, room).json(), join(client, room).json()
    base = f"{URL}/{room['id']}"
    assert client.delete(f"{base}/people/{a['id']}", headers=auth(room["token"])).status_code == 204
    assert client.delete(base, headers=auth(b["token"])).status_code == 403
    assert client.delete(base, headers=auth(room["token"])).status_code == 204
    assert client.get(base).status_code == 404
    assert client.get(f"{base}/people/{b['id']}").status_code == 404
    assert join(client, room).status_code == 404


def test_unknown_rooms_and_bad_ids(client):
    assert client.get(f"{URL}/{'a' * 22}").status_code == 404
    assert join(client, {"id": "a" * 22}).status_code == 404
    assert client.get(f"{URL}/owner").status_code == 422


def test_a_map_has_to_fit(client, room, monkeypatch):
    monkeypatch.setattr(main.settings, "max_room_map_mb", 1)
    assert join(client, room, b"x" * (main.MB + 1)).status_code == 413
    assert join(client, room, b"").status_code == 422
    assert people(client, room) == []


def test_redis_forgets_everything_at_once():
    import asyncio

    async def check():
        redis = fakeredis.FakeAsyncRedis()
        store = RedisStore(redis)
        await store.create("r", "o")
        await redis.expire("room:r", 1000)
        assert await store.add("r", "p", "t", b"x") == "ok"
        assert 900 < await redis.ttl("room:r:p") <= 1000
        assert await redis.ttl("room:r") <= ROOM_SECONDS
        await redis.delete("room:r")
        assert await store.add("r", "q", "t", b"x") == "missing"
        assert not await redis.exists("room:r")

    asyncio.run(check())


def test_memory_forgets_too(monkeypatch):
    with TestClient(main.app) as c:
        main.app.state.rooms = MemoryStore()
        room = c.post(URL).json()
        monkeypatch.setattr("app.rooms.time.time", lambda: room["expires"] + 1)
        assert c.get(f"{URL}/{room['id']}").status_code == 404


def test_rooms_can_be_off_or_broken():
    class Broken(MemoryStore):
        async def create(self, *_):
            raise ConnectionError("redis://user:password@host")

    with TestClient(main.app) as c:
        main.app.state.rooms = None
        assert c.post(URL).json()["error"]["code"] == "rooms_off"
        main.app.state.rooms = Broken()
        r = c.post(URL)
        assert r.status_code == 503
        assert "password" not in r.text


def test_cors_lets_the_site_remove_people(client):
    r = client.options(
        f"{URL}/x",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "DELETE",
            "Access-Control-Request-Headers": "authorization",
        },
    )
    assert r.status_code == 200
