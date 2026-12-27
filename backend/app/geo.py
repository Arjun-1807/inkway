"""Offline reverse geocoding: which city, country and time zone a coordinate is in.

Uses a bundled GeoNames extract, so nobody's coordinates are sent to a geocoding service.
"""

import gzip
import math
from collections import defaultdict
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from .parsing.common import km_between

DATA = Path(__file__).parent / "data" / "cities.tsv.gz"

# Beyond this the nearest listed city says nothing useful about where you are.
MAX_KM = 120


@dataclass(frozen=True, slots=True)
class City:
    id: int
    name: str
    country: str
    lat: float
    lng: float
    population: int
    timezone: str

    @property
    def radius_km(self) -> float:
        """Rough built-up radius: about 40 km for 9 million people, 3 km for 15,000."""
        return 2 + math.sqrt(self.population) / 80


@dataclass(frozen=True, slots=True)
class Location:
    city: City
    # False when the point is outside the city, so the label should read "near".
    inside: bool
    timezone: str


class Gazetteer:
    def __init__(self, path: Path = DATA) -> None:
        self.cities: list[City] = []
        self._cells: dict[tuple[int, int], list[City]] = defaultdict(list)
        with gzip.open(path, "rt", encoding="utf-8") as f:
            for i, line in enumerate(f):
                name, country, lat, lng, population, tz = line.rstrip("\n").split("\t")
                city = City(i, name, country, float(lat), float(lng), int(population), tz)
                self.cities.append(city)
                self._cells[self._cell(city.lat, city.lng)].append(city)
        self._lookup = lru_cache(maxsize=50_000)(self._find)

    @staticmethod
    def _cell(lat: float, lng: float) -> tuple[int, int]:
        return math.floor(lat), math.floor(lng) % 360

    def locate(self, lat: float, lng: float) -> Location | None:
        # Rounding to about 1 km makes the cache effective along a daily route.
        return self._lookup(round(lat, 2), round(lng, 2))

    def _find(self, lat: float, lng: float) -> Location | None:
        row, col = self._cell(lat, lng)
        lat_reach = math.ceil(MAX_KM / 111)
        lng_reach = min(180, math.ceil(MAX_KM / (111 * max(0.02, math.cos(math.radians(lat))))))
        near = [
            (km_between((lat, lng), (c.lat, c.lng)), c)
            for r in range(row - lat_reach, row + lat_reach + 1)
            for k in {(col + d) % 360 for d in range(-lng_reach, lng_reach + 1)}
            for c in self._cells.get((r, k), ())
        ]
        near = [n for n in near if n[0] <= MAX_KM]
        if not near:
            return None
        _, closest = min(near, key=lambda n: n[0])
        # Name the big city rather than its suburb, but not one in another country. The country
        # is that of the closest city, so it can be wrong within a few km of a border.
        covering = [c for d, c in near if c.country == closest.country and d <= c.radius_km]
        if covering:
            city = max(covering, key=lambda c: c.population)
            return Location(city, True, closest.timezone)
        # On the outskirts, "near Frankfurt" says more than the closest small town. Airports
        # are the usual case.
        outskirts = [c for d, c in near if c.country == closest.country and d <= 2.2 * c.radius_km]
        if outskirts:
            closest_big = max(outskirts, key=lambda c: c.population)
            return Location(closest_big, False, closest.timezone)
        return Location(closest, False, closest.timezone)


@lru_cache(maxsize=1)
def gazetteer() -> Gazetteer:
    return Gazetteer()
