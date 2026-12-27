"""The shape every export format is normalised into, plus small shared helpers."""

import math
import re
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Literal

Source = Literal["android", "ios", "takeout"]
PlaceKind = Literal["home", "work"]

_NUMBER = re.compile(r"-?\d+(?:\.\d+)?")


@dataclass(slots=True)
class Activity:
    start: float
    end: float
    label: str | None
    km: float


@dataclass(slots=True)
class Visit:
    start: float
    end: float
    lat: float
    lng: float
    kind: PlaceKind | None
    # A visit inside a bigger one (a shop in a mall). Kept as a place, not counted as dwell.
    nested: bool


@dataclass(slots=True)
class Export:
    source: Source
    # Epoch second -> (lat, lng). Keyed by time so that paths and trip ends merge cleanly.
    points: dict[float, tuple[float, float]] = field(default_factory=dict)
    activities: list[Activity] = field(default_factory=list)
    visits: list[Visit] = field(default_factory=list)

    @property
    def empty(self) -> bool:
        return not self.points and not self.visits


def parse_time(value: Any) -> float | None:
    if not isinstance(value, str):
        return None
    try:
        return datetime.fromisoformat(value).timestamp()
    except (ValueError, OverflowError):
        return None


def valid_coord(lat: float, lng: float) -> tuple[float, float] | None:
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        return None
    # 0,0 is what a missing fix looks like, never somewhere a phone has been.
    if lat == 0 and lng == 0:
        return None
    return lat, lng


def parse_latlng(value: Any) -> tuple[float, float] | None:
    """Read '12.97°, 77.59°' (Android) or 'geo:12.97,77.59' (iPhone)."""
    if not isinstance(value, str):
        return None
    numbers = _NUMBER.findall(value)
    if len(numbers) < 2:
        return None
    return valid_coord(float(numbers[0]), float(numbers[1]))


def to_float(value: Any) -> float:
    """iPhone exports write numbers as strings. Anything unreadable counts as zero."""
    try:
        number = float(value)
    except (TypeError, ValueError):
        return 0.0
    return number if math.isfinite(number) else 0.0


def place_kind(label: Any) -> PlaceKind | None:
    if not isinstance(label, str):
        return None
    label = label.upper()
    if "HOME" in label:
        return "home"
    if "WORK" in label:
        return "work"
    return None


def as_dict(value: Any) -> dict:
    return value if isinstance(value, dict) else {}


def as_list(value: Any) -> list:
    return value if isinstance(value, list) else []


def km_between(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lng1, lat2, lng2 = map(math.radians, (*a, *b))
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    )
    return 12742 * math.asin(min(1.0, math.sqrt(h)))
