import logging
import zlib
from contextlib import asynccontextmanager
from typing import Annotated

import orjson
from fastapi import Depends, FastAPI, Header, Path, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from redis.exceptions import RedisError

from .errors import ExportError
from .geo import gazetteer
from .parsing import parse_export
from .replay import build_replay
from .rooms import MAX_PEOPLE, Room, RoomStore, hashed, matches, new_token, open_store
from .schemas import ErrorResponse, Replay

log = logging.getLogger("inkway")
MB = 1024 * 1024


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="INKWAY_", env_file=".env", extra="ignore")

    # Comma-separated origins allowed to call the API, or * for any.
    cors_origins: str = "http://localhost:3000"
    # Also allow origins matching this pattern, e.g. for Vercel preview deployments.
    cors_origin_regex: str | None = None
    max_upload_mb: int = 16
    max_unpacked_mb: int = 80
    # Where rooms are kept: redis:// or rediss://, or memory:// for development. Unset: no rooms.
    redis_url: SecretStr | None = None
    # The most one person can put in a room. A year is about 0.3 MB.
    max_room_map_mb: int = 2


settings = Settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    gazetteer()  # load once up front, so the first upload isn't slow
    app.state.rooms = open_store(settings.redis_url and settings.redis_url.get_secret_value())
    yield


app = FastAPI(
    title="Inkway API",
    summary="Turns a Google Timeline export into a compact, map-ready replay.",
    version="0.1.0",
    lifespan=lifespan,
)
app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=5)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip().rstrip("/") for o in settings.cors_origins.split(",") if o.strip()],
    allow_origin_regex=settings.cors_origin_regex,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "Content-Encoding", "Authorization"],
    max_age=86400,
)


@app.exception_handler(ExportError)
async def export_error(_: Request, exc: ExportError) -> JSONResponse:
    body = {"error": {"code": exc.code, "message": exc.message}}
    return JSONResponse(body, status_code=exc.status)


@app.exception_handler(RedisError)
async def store_error(_: Request, exc: RedisError) -> JSONResponse:
    # The type only: the message can hold the store's address.
    log.error("room store failed: %s", type(exc).__name__)
    message = "Rooms aren't working right now. Try again in a few minutes."
    body = {"error": {"code": "rooms_unavailable", "message": message}}
    return JSONResponse(body, status_code=503)


@app.get("/healthz")
async def healthz() -> dict[str, str]:
    return {"status": "ok"}


async def read_body(request: Request) -> bytes:
    """Read the upload, unpacking gzip as it arrives and stopping at the size limits."""
    too_large = ExportError(
        "too_large",
        f"This export is over the {settings.max_unpacked_mb} MB limit once unpacked.",
        413,
    )
    encoding = request.headers.get("content-encoding", "identity").lower()
    if encoding not in ("identity", "gzip"):
        raise ExportError("bad_encoding", "Send the export as plain JSON or gzip.", 415)
    unzip = zlib.decompressobj(wbits=31) if encoding == "gzip" else None
    limit = settings.max_unpacked_mb * MB
    received, out = 0, bytearray()
    try:
        async for chunk in request.stream():
            received += len(chunk)
            if unzip:
                if received > settings.max_upload_mb * MB:
                    raise too_large
                # Bounding the output keeps a zip bomb from filling memory.
                chunk = unzip.decompress(chunk, limit - len(out) + 1)
            out += chunk
            if len(out) > limit:
                raise too_large
    except zlib.error as exc:
        raise ExportError("invalid_gzip", "The upload was damaged on the way. Try again.") from exc
    if unzip and not unzip.eof:
        raise ExportError("invalid_gzip", "The upload was cut short. Try again.")
    return bytes(out)


def make_replay(body: bytes) -> bytes:
    try:
        data = orjson.loads(body)
    except orjson.JSONDecodeError as exc:
        raise ExportError(
            "invalid_json",
            "This file isn't valid JSON. It may not have finished downloading. Export it again.",
        ) from exc
    del body
    replay = build_replay(parse_export(data), gazetteer())
    # Counts only. Never log where anyone has been.
    log.info("replay source=%s points=%d", replay.source, len(replay.points))
    return replay.model_dump_json().encode()


@app.post(
    "/api/v1/replays",
    response_model=Replay,
    responses={s: {"model": ErrorResponse} for s in (413, 415, 422)},
    openapi_extra={
        "requestBody": {"required": True, "content": {"application/json": {"schema": {}}}}
    },
)
async def create_replay(request: Request):
    """Convert an export. The upload is held in memory for the request and never stored."""
    body = await read_body(request)
    return Response(await run_in_threadpool(make_replay, body), media_type="application/json")


# --- rooms --------------------------------------------------------------------------


class NewRoom(BaseModel):
    id: str
    token: str
    """Closes the room, or removes anyone from it."""
    expires: int


class RoomView(BaseModel):
    expires: int
    people: list[str]
    """Their ids, in the order they joined."""


class Joined(BaseModel):
    id: str
    token: str
    """Removes this person."""


Id = Annotated[str, Path(pattern=r"^[A-Za-z0-9_-]{22}$")]
ROOM_ERRORS = {s: {"model": ErrorResponse} for s in (403, 404, 409, 413, 503)}


def room_store(request: Request) -> RoomStore:
    if request.app.state.rooms is None:
        raise ExportError("rooms_off", "Rooms aren't switched on for this site.", 503)
    return request.app.state.rooms


Rooms = Annotated[RoomStore, Depends(room_store)]


def gone() -> ExportError:
    return ExportError("room_gone", "This room has expired or was closed.", 404)


async def find_room(rooms: Rooms, room: Id) -> Room:
    if found := await rooms.look(room):
        return found
    raise gone()


Found = Annotated[Room, Depends(find_room)]


def bearer(authorization: Annotated[str, Header()] = "") -> str:
    return authorization.removeprefix("Bearer ")


Token = Annotated[str, Depends(bearer)]


@app.post("/api/v1/rooms", status_code=201, responses=ROOM_ERRORS)
async def create_room(rooms: Rooms) -> NewRoom:
    room, token = new_token(), new_token()
    expires = await rooms.create(room, hashed(token))
    return NewRoom(id=room, token=token, expires=int(expires))


@app.get("/api/v1/rooms/{room}", responses=ROOM_ERRORS)
async def look_in_room(found: Found, response: Response) -> RoomView:
    response.headers["Cache-Control"] = "no-store"
    return RoomView(expires=int(found.expires), people=list(found.people))


@app.post("/api/v1/rooms/{room}/people", status_code=201, responses=ROOM_ERRORS)
async def join_room(request: Request, rooms: Rooms, room: Id) -> Joined:
    """Add a map. The body is already encrypted, and is stored as it is."""
    limit = settings.max_room_map_mb * MB
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > limit:
            raise ExportError(
                "too_large", "This map is too big for a room. Choose the last 12 months.", 413
            )
    if not data:
        raise ExportError("empty", "The map didn't arrive. Try again.")
    person, token = new_token(), new_token()
    added = await rooms.add(room, person, hashed(token), bytes(data))
    if added == "missing":
        raise gone()
    if added == "full":
        raise ExportError("room_full", f"This room is full. It holds {MAX_PEOPLE} people.", 409)
    return Joined(id=person, token=token)


@app.get("/api/v1/rooms/{room}/people/{person}", responses=ROOM_ERRORS)
async def read_map(rooms: Rooms, room: Id, person: Id) -> Response:
    data = await rooms.read(room, person)
    if data is None:
        raise ExportError("person_gone", "This person has left the room.", 404)
    headers = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}
    return Response(data, media_type="application/octet-stream", headers=headers)


@app.delete("/api/v1/rooms/{room}/people/{person}", status_code=204, responses=ROOM_ERRORS)
async def leave_room(rooms: Rooms, found: Found, room: Id, person: Id, token: Token) -> None:
    """For the person themselves, or whoever made the room."""
    if not matches(token, found.owner, found.people.get(person)):
        raise ExportError("not_yours", "Only they or whoever made the room can do that.", 403)
    await rooms.remove(room, person)


@app.delete("/api/v1/rooms/{room}", status_code=204, responses=ROOM_ERRORS)
async def close_room(rooms: Rooms, found: Found, room: Id, token: Token) -> None:
    if not matches(token, found.owner):
        raise ExportError("not_yours", "Only whoever made the room can close it.", 403)
    await rooms.close(room)
