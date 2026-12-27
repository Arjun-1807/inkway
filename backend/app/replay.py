"""Build the replay document from a normalised export."""

import bisect
import itertools
import math
from collections import Counter, defaultdict
from collections.abc import Iterable
from datetime import UTC, datetime
from functools import lru_cache
from zoneinfo import ZoneInfo

from .geo import Gazetteer, Location
from .parsing.common import Activity, Export, Visit, km_between
from .schemas import City, Replay

HOUR, DAY = 3600, 86400

MODES = ["foot", "bicycle", "motorbike", "car", "bus", "metro", "train", "ferry", "flight"]
FOOT, BICYCLE, MOTORBIKE, CAR, BUS, METRO, TRAIN, FERRY, FLIGHT = range(len(MODES))
STILL = -1

LABELS = {
    "WALKING": FOOT, "RUNNING": FOOT, "ON_FOOT": FOOT, "HIKING": FOOT,
    "CYCLING": BICYCLE,
    "MOTORCYCLING": MOTORBIKE,
    "IN_PASSENGER_VEHICLE": CAR, "IN_VEHICLE": CAR, "IN_TAXI": CAR, "DRIVING": CAR,
    "IN_BUS": BUS,
    "IN_SUBWAY": METRO,
    "IN_TRAIN": TRAIN, "IN_TRAM": TRAIN,
    "IN_FERRY": FERRY, "BOATING": FERRY, "SAILING": FERRY,
    "FLYING": FLIGHT,
}  # fmt: skip

# Faster than this on average and the label is wrong. Google likes to call flights ferries.
TOP_SPEED = {
    FOOT: 25, BICYCLE: 60, MOTORBIKE: 160, CAR: 170, BUS: 130, METRO: 120, TRAIN: 350, FERRY: 90,
}  # fmt: skip

JITTER_KM = 0.04
MIN_STOP = 5 * 60
LONG_HOP_KM = 300
FLYING_KMH = 300
MIN_FLIGHT_KM = 100
MAX_FLIGHT_GAP = 2 * DAY
MIN_LAYOVER = 45 * 60
SAME_PLACE_KM = 0.15
BASE_WINDOW_DAYS = 30
SAME_BASE_KM = 100

Fix = tuple[float, float, float]  # time, lat, lng


def build_replay(export: Export, gazetteer: Gazetteer) -> Replay:
    fixes = _drop_jitter(_all_fixes(export))
    activities = sorted(_labelled(export.activities), key=lambda a: a[0])
    modes = _point_modes(fixes, activities)
    fixes, modes, flights = _join_flights(fixes, modes)

    # Flights come from the path, because the labels for them are unreliable.
    trips = [a for a in activities if a[2] != FLIGHT] + flights
    trips.sort()

    start = math.floor(min([fixes[0][0], *(v.start for v in export.visits)]))
    end = math.ceil(max([fixes[-1][0], *(v.end for v in export.visits), *(t[1] for t in trips)]))

    def rel(t: float) -> int:
        return max(0, round(t - start))

    cities = _CityList()
    places, stays = _places(export.visits, gazetteer, cities)
    located = [(t, gazetteer.locate(lat, lng)) for t, lat, lng in fixes]

    return Replay(
        source=export.source,
        start=start,
        end=end - start,
        modes=MODES,
        points=[
            (rel(t), round(lat, 5), round(lng, 5), m)
            for (t, lat, lng), m in zip(fixes, modes, strict=True)
        ],
        trips=[(rel(s), rel(e), m, round(km, 2)) for s, e, m, km in trips],
        stays=[(rel(v.start), rel(v.end), i) for v, i in stays],
        places=places,
        whereabouts=_changes(
            (rel(t), (cities.index(where), where.inside if where else False))
            for t, where in located
        ),
        zones=[(t, z[0]) for t, z in _changes(_offsets(located, fixes, start), flat=False)],
        bases=[(rel(t), round(lat, 3), round(lng, 3)) for t, lat, lng in _bases(export, fixes)],
        cities=cities.items,
    )


# --- path -------------------------------------------------------------------------


def _all_fixes(export: Export) -> list[Fix]:
    fixes = [(t, lat, lng) for t, (lat, lng) in export.points.items()]
    if not fixes:
        # Some exports only list visits. Joining them up still makes a map.
        fixes = [(v.start, v.lat, v.lng) for v in export.visits]
    fixes.sort()
    return fixes


def _drop_jitter(fixes: list[Fix]) -> list[Fix]:
    """Collapse a phone sitting still into an arrival and, for a real stop, a departure."""
    kept = fixes[:1]
    last_seen = fixes[0][0]
    for fix in fixes[1:]:
        if km_between(kept[-1][1:], fix[1:]) >= JITTER_KM:
            if last_seen - kept[-1][0] >= MIN_STOP:
                kept.append((last_seen, *kept[-1][1:]))
            kept.append(fix)
        last_seen = fix[0]
    return kept


def _labelled(activities: Iterable[Activity]) -> list[tuple[float, float, int, float]]:
    """Resolve labels to modes, overruling any that are physically impossible."""
    out = []
    for a in activities:
        mode = LABELS.get(a.label or "", CAR)
        hours = max(a.end - a.start, 60) / HOUR
        if mode != FLIGHT and a.km > LONG_HOP_KM and a.km / hours > TOP_SPEED[mode]:
            mode = FLIGHT
        out.append((a.start, a.end, mode, a.km))
    return out


def _point_modes(fixes: list[Fix], activities: list[tuple[float, float, int, float]]) -> list[int]:
    starts = [a[0] for a in activities]
    distance = Counter()
    for _, _, mode, km in activities:
        if mode not in (FOOT, FLIGHT):
            distance[mode] += km
    # What an unlabelled journey most likely was: whatever this person usually takes.
    usual = distance.most_common(1)[0][0] if distance else CAR

    def label_between(before: float, now: float) -> int | None:
        """The mode of whichever activity covers most of this step."""
        i = bisect.bisect_right(starts, now)
        overlaps = [
            (min(end, now) - max(begin, before), mode)
            for begin, end, mode, _ in activities[max(0, i - 3) : i]
        ]
        best = max(overlaps, default=(0, STILL))
        return best[1] if best[0] > 0 else None

    modes = [STILL]
    for a, b in itertools.pairwise(fixes):
        km = km_between(a[1:], b[1:])
        seconds = max(b[0] - a[0], 1)
        kmh = km / seconds * HOUR
        label = label_between(a[0], b[0])
        if km == 0:
            modes.append(STILL)
        elif km > LONG_HOP_KM or (kmh > FLYING_KMH and km > MIN_FLIGHT_KM):
            plausible = label not in (None, FLIGHT) and kmh <= TOP_SPEED[label]
            if plausible:
                modes.append(label)
            else:
                # Location was off for days, then came back elsewhere: we can't say how.
                modes.append(FLIGHT if seconds <= MAX_FLIGHT_GAP else STILL)
        elif label is not None and label != FLIGHT:
            modes.append(label)
        elif km < SAME_PLACE_KM:
            modes.append(STILL)
        else:
            modes.append(FOOT if kmh < 7 else usual)
    return modes


def _join_flights(
    fixes: list[Fix], modes: list[int]
) -> tuple[list[Fix], list[int], list[tuple[float, float, int, float]]]:
    """Merge a flight logged as several hops into one, dropping the points in between.

    A long wait before the next hop means the plane landed, so layovers stay separate.
    """
    out_fixes, out_modes = fixes[:1], modes[:1]
    flights = []
    for i in range(1, len(fixes)):
        aloft = fixes[i][0] - fixes[i - 1][0] < MIN_LAYOVER
        if modes[i] == FLIGHT and out_modes[-1] == FLIGHT and aloft:
            out_fixes[-1] = fixes[i]
        else:
            out_fixes.append(fixes[i])
            out_modes.append(modes[i])
    for a, b, mode in zip(out_fixes, out_fixes[1:], out_modes[1:], strict=False):
        if mode == FLIGHT:
            flights.append((a[0], b[0], FLIGHT, km_between(a[1:], b[1:])))
    return out_fixes, out_modes, flights


# --- places -----------------------------------------------------------------------


class _CityList:
    """Only the cities this replay mentions, numbered in order of appearance."""

    def __init__(self) -> None:
        self.items: list[City] = []
        self._index: dict[int, int] = {}

    def index(self, where: Location | None) -> int:
        if where is None:
            return -1
        c = where.city
        if c.id not in self._index:
            self._index[c.id] = len(self.items)
            self.items.append(City(name=c.name, country=c.country, lat=c.lat, lng=c.lng))
        return self._index[c.id]


def _places(visits: list[Visit], gazetteer: Gazetteer, cities: _CityList):
    """Cluster visits that are within 150 m of each other into one place."""
    cell = 0.002  # about 220 m of latitude, so a match is always in a neighbouring cell
    grid: dict[tuple[int, int], list[int]] = defaultdict(list)
    spots: list[tuple[float, float]] = []
    kinds: list[Counter] = []
    where: list[int] = []
    stays = []

    for v in sorted(visits, key=lambda v: v.start):
        here = (v.lat, v.lng)
        # A degree of longitude shrinks towards the poles, so widen the cells to match.
        cell_lng = cell / max(0.05, math.cos(math.radians(round(v.lat))))
        row, col = math.floor(v.lat / cell), math.floor(v.lng / cell_lng)
        match = min(
            (
                (km_between(here, spots[i]), i)
                for r in range(row - 1, row + 2)
                for c in range(col - 1, col + 2)
                for i in grid.get((r, c), ())
            ),
            default=(math.inf, -1),
        )
        if match[0] <= SAME_PLACE_KM:
            i = match[1]
        else:
            i = len(spots)
            spots.append(here)
            kinds.append(Counter())
            location = gazetteer.locate(*here)
            where.append(cities.index(location if location and location.inside else None))
            grid[(row, col)].append(i)
        kinds[i][v.kind] += 1
        stays.append((v, i))

    places = [
        (round(lat, 5), round(lng, 5), city, kind.most_common(1)[0][0])
        for (lat, lng), city, kind in zip(spots, where, kinds, strict=True)
    ]
    return places, stays


def _bases(export: Export, fixes: list[Fix]) -> list[Fix]:
    """Where life was centred over time, so a trip can be told apart from moving house.

    For each day, the base is the area with the most time spent in it over the
    surrounding two months.
    """
    dwell = [(v.start, v.end, v.lat, v.lng) for v in export.visits if not v.nested]
    if not dwell:
        dwell = [
            (a[0], min(b[0], a[0] + DAY / 2), a[1], a[2]) for a, b in itertools.pairwise(fixes)
        ]
    if not dwell:
        return [fixes[0]]

    # day -> area -> [seconds, seconds * lat, seconds * lng]
    days: dict[int, dict[tuple[int, int], list[float]]] = defaultdict(dict)
    for start, end, lat, lng in dwell:
        seconds = min(end - start, 3 * DAY) + 1
        area = (round(lat * 2), round(lng * 2))
        total = days[int(start // DAY)].setdefault(area, [0.0, 0.0, 0.0])
        total[0] += seconds
        total[1] += seconds * lat
        total[2] += seconds * lng

    window: dict[tuple[int, int], list[float]] = defaultdict(lambda: [0.0, 0.0, 0.0])

    def shift(day: int, sign: int) -> None:
        for area, values in days.get(day, {}).items():
            for i, value in enumerate(values):
                window[area][i] += sign * value

    first, last = min(days), max(days)
    for day in range(first, first + BASE_WINDOW_DAYS):
        shift(day, 1)
    bases: list[Fix] = []
    for day in range(first, last + 1):
        shift(day + BASE_WINDOW_DAYS, 1)
        shift(day - BASE_WINDOW_DAYS - 1, -1)
        seconds, lat, lng = max(window.values(), key=lambda v: v[0])
        if seconds < 1:
            continue  # nothing logged for two months, so assume no change
        base = (day * DAY, lat / seconds, lng / seconds)
        if not bases or km_between(bases[-1][1:], base[1:]) > SAME_BASE_KM:
            bases.append(base)
    return bases


# --- labels over time ---------------------------------------------------------------


def _changes(rows, flat: bool = True) -> list:
    """Keep only the rows where the value differs from the one before."""
    out, last = [], object()
    for t, value in rows:
        if value != last:
            out.append((t, *value) if flat else (t, value))
            last = value
    return out


@lru_cache(maxsize=512)
def _zone(name: str) -> ZoneInfo:
    return ZoneInfo(name)


def _offsets(located, fixes: list[Fix], start: int):
    for (t, where), (_, _, lng) in zip(located, fixes, strict=True):
        if where:
            offset = datetime.fromtimestamp(t, UTC).astimezone(_zone(where.timezone)).utcoffset()
            minutes = round(offset.total_seconds() / 60)
        else:
            minutes = round(lng / 15) * 60  # open sea: nautical time
        yield max(0, round(t - start)), (minutes,)
