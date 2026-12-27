import logging
import zlib
from contextlib import asynccontextmanager

import orjson
from fastapi import FastAPI, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from pydantic_settings import BaseSettings, SettingsConfigDict

from .errors import ExportError
from .geo import gazetteer
from .parsing import parse_export
from .replay import build_replay
from .schemas import ErrorResponse, Replay

log = logging.getLogger("timeline")
MB = 1024 * 1024


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="TIMELINE_", env_file=".env", extra="ignore")

    # Comma-separated origins allowed to call the API, or * for any.
    cors_origins: str = "http://localhost:3000"
    # Also allow origins matching this pattern, e.g. for Vercel preview deployments.
    cors_origin_regex: str | None = None
    max_upload_mb: int = 16
    max_unpacked_mb: int = 80


settings = Settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    gazetteer()  # load once up front, so the first upload isn't slow
    yield


app = FastAPI(
    title="Timeline API",
    summary="Turns a Google Timeline export into a compact, map-ready replay.",
    version="0.1.0",
    lifespan=lifespan,
)
app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=5)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip().rstrip("/") for o in settings.cors_origins.split(",") if o.strip()],
    allow_origin_regex=settings.cors_origin_regex,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Content-Encoding"],
    max_age=86400,
)


@app.exception_handler(ExportError)
async def export_error(_: Request, exc: ExportError) -> JSONResponse:
    body = {"error": {"code": exc.code, "message": exc.message}}
    return JSONResponse(body, status_code=exc.status)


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
