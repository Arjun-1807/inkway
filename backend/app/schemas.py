"""The replay document the frontend draws.

Rows are tuples rather than objects because a long export has six figures of points.
Every time is in whole seconds since `start`. `mode` indexes into `modes`; -1 means
"not travelling".
"""

from typing import Literal

from pydantic import BaseModel

Point = tuple[int, float, float, int]  # time, lat, lng, mode used to get here
Trip = tuple[int, int, int, float]  # start, end, mode, km
Stay = tuple[int, int, int]  # start, end, index into places
Place = tuple[float, float, int, Literal["home", "work"] | None]  # lat, lng, city (-1: none), kind
Whereabouts = tuple[int, int, bool]  # from time, city (-1: none), inside the city
Zone = tuple[int, int]  # from time, UTC offset in minutes
Base = tuple[int, float, float]  # from time, lat, lng


class City(BaseModel):
    name: str
    country: str  # ISO 3166 alpha-2
    lat: float
    lng: float


class Replay(BaseModel):
    version: Literal[1] = 1
    source: Literal["android", "ios", "takeout"]
    start: int  # epoch seconds
    end: int  # seconds since start
    modes: list[str]
    points: list[Point]
    trips: list[Trip]
    stays: list[Stay]
    places: list[Place]
    cities: list[City]
    whereabouts: list[Whereabouts]
    zones: list[Zone]
    bases: list[Base]  # where life was centred, and from when


class ErrorDetail(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorDetail
