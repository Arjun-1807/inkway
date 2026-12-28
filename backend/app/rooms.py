"""Rooms: a place for friends to put their maps together.

Each map is encrypted in the browser. The key is in the part of the link after the #, which
browsers never send, so what is stored can't be read by this server or by whoever hosts it.
A room and everything in it disappears on its own after `ROOM_SECONDS`.
"""

import hashlib
import hmac
import secrets
import time
from dataclasses import dataclass, field
from typing import Literal, Protocol

from redis.asyncio import Redis

ROOM_SECONDS = 7 * 24 * 3600
MAX_PEOPLE = 6

Added = Literal["ok", "missing", "full"]


@dataclass
class Room:
    owner: str  # hash of the token that can close the room
    expires: float  # epoch seconds
    people: dict[str, str] = field(default_factory=dict)  # id -> hash of their token, oldest first


class RoomStore(Protocol):
    async def create(self, room: str, owner: str) -> float: ...
    async def look(self, room: str) -> Room | None: ...
    async def add(self, room: str, person: str, token: str, data: bytes) -> Added: ...
    async def read(self, room: str, person: str) -> bytes | None: ...
    async def remove(self, room: str, person: str) -> None: ...
    async def close(self, room: str) -> None: ...


def new_token() -> str:
    """128 random bits, too many to guess. 22 characters."""
    return secrets.token_urlsafe(16)


def hashed(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def matches(token: str, *hashes: str | None) -> bool:
    mine = hashed(token)
    return any([hmac.compare_digest(mine, h) for h in hashes if h])


class MemoryStore:
    """For development and tests. A restart empties it."""

    def __init__(self) -> None:
        self.rooms: dict[str, Room] = {}
        self.data: dict[tuple[str, str], bytes] = {}

    async def create(self, room: str, owner: str) -> float:
        for old in [r for r in self.rooms if self._live(r) is None]:
            await self.close(old)
        expires = time.time() + ROOM_SECONDS
        self.rooms[room] = Room(owner, expires)
        return expires

    def _live(self, room: str) -> Room | None:
        found = self.rooms.get(room)
        return found if found and found.expires > time.time() else None

    async def look(self, room: str) -> Room | None:
        return self._live(room)

    async def add(self, room: str, person: str, token: str, data: bytes) -> Added:
        found = self._live(room)
        if not found:
            return "missing"
        if len(found.people) >= MAX_PEOPLE:
            return "full"
        found.people[person] = token
        self.data[room, person] = data
        return "ok"

    async def read(self, room: str, person: str) -> bytes | None:
        return self.data.get((room, person)) if self._live(room) else None

    async def remove(self, room: str, person: str) -> None:
        if found := self.rooms.get(room):
            found.people.pop(person, None)
        self.data.pop((room, person), None)

    async def close(self, room: str) -> None:
        self.rooms.pop(room, None)
        for key in [k for k in self.data if k[0] == room]:
            del self.data[key]


# In one step, so a seventh person can't slip in, and nobody can revive a room that just expired.
ADD = """
if redis.call('EXISTS', KEYS[1]) == 0 then return 'missing' end
if redis.call('HLEN', KEYS[1]) - 1 >= tonumber(ARGV[4]) then return 'full' end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
redis.call('SET', KEYS[2], ARGV[3], 'PX', redis.call('PTTL', KEYS[1]))
return 'ok'
"""


class RedisStore:
    """A hash per room (`owner`, then a field per person) and a key per map, all with one expiry."""

    def __init__(self, redis: Redis) -> None:
        self.redis = redis

    async def create(self, room: str, owner: str) -> float:
        async with self.redis.pipeline(transaction=True) as pipe:
            pipe.hset(_key(room), "owner", owner)
            pipe.expire(_key(room), ROOM_SECONDS)
            await pipe.execute()
        return time.time() + ROOM_SECONDS

    async def look(self, room: str) -> Room | None:
        async with self.redis.pipeline(transaction=True) as pipe:
            pipe.hgetall(_key(room))
            pipe.pttl(_key(room))
            fields, left = await pipe.execute()
        if not fields:
            return None
        values = {k.decode(): v.decode() for k, v in fields.items()}
        owner = values.pop("owner")
        # Redis doesn't keep fields in order, so each one starts with when it was added.
        joined = sorted(values.items(), key=lambda item: item[1])
        people = {person: value.split(":")[1] for person, value in joined}
        return Room(owner, time.time() + left / 1000, people)

    async def add(self, room: str, person: str, token: str, data: bytes) -> Added:
        value = f"{time.time_ns():020d}:{token}"
        added = await self.redis.eval(
            ADD, 2, _key(room), _key(room, person), person, value, data, MAX_PEOPLE
        )
        return added.decode()

    async def read(self, room: str, person: str) -> bytes | None:
        return await self.redis.get(_key(room, person))

    async def remove(self, room: str, person: str) -> None:
        async with self.redis.pipeline(transaction=True) as pipe:
            pipe.hdel(_key(room), person)
            pipe.delete(_key(room, person))
            await pipe.execute()

    async def close(self, room: str) -> None:
        fields = await self.redis.hkeys(_key(room))
        people = [f.decode() for f in fields if f != b"owner"]
        await self.redis.delete(_key(room), *[_key(room, p) for p in people])


def _key(*parts: str) -> str:
    return ":".join(["room", *parts])


def open_store(url: str | None) -> RoomStore | None:
    """None leaves rooms switched off. `memory://` is for development."""
    if not url:
        return None
    if url == "memory://":
        return MemoryStore()
    return RedisStore(Redis.from_url(url, socket_timeout=10, socket_connect_timeout=5))
