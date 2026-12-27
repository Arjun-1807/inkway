"""Generate the demo replay at frontend/public/sample.json.

    uv run python scripts/make_sample.py

It follows an invented person living in Lisbon for a year. Nothing in it comes from a real
export. Routes between the made-up stops come from the public OSRM demo server, at one
request a second as its usage policy asks, and are cached in the system temp folder.
"""

import itertools
import json
import math
import random
import sys
import tempfile
import time
import urllib.request
from datetime import UTC, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))

from app.geo import gazetteer  # noqa: E402
from app.parsing import parse_export  # noqa: E402
from app.parsing.common import km_between  # noqa: E402
from app.replay import build_replay  # noqa: E402

OUT = ROOT.parent / "frontend" / "public" / "sample.json"
CACHE = Path(tempfile.gettempdir()) / "timeline-sample-routes.json"
rng = random.Random(7)

# Public landmarks and stations only.
HOME = (38.7169, -9.1300)
OFFICE = (38.7681, -9.0980)
LISBON = {
    "belem": (38.6968, -9.2030), "gulbenkian": (38.7372, -9.1540), "lx": (38.7033, -9.1787),
    "estrela": (38.7146, -9.1597), "benfica": (38.7527, -9.1847), "chiado": (38.7107, -9.1421),
    "alvalade": (38.7530, -9.1440), "cacilhas": (38.6880, -9.1480), "monsanto": (38.7280, -9.1870),
}  # fmt: skip
DAY_TRIPS = {
    "cascais": (38.6970, -9.4210), "sintra": (38.7970, -9.3900), "caparica": (38.6440, -9.2370),
    "ericeira": (38.9630, -9.4170), "setubal": (38.5240, -8.8930), "guincho": (38.7320, -9.4720),
    "mafra": (38.9370, -9.3270), "sesimbra": (38.4440, -9.1010),
}  # fmt: skip
AIRPORT = (38.7742, -9.1342)
PORTO = [(41.1489, -8.5853), (41.1405, -8.6110), (41.1579, -8.6291), (41.1690, -8.6890)]
ALGARVE = [(37.1028, -8.6730), (37.0194, -7.9322), (37.0090, -8.9450), (37.1360, -8.5380)]
LONDON = [(51.4700, -0.4543), (51.5308, -0.1238), (51.5033, -0.1195), (51.5390, -0.1426),
          (51.4769, -0.0005)]  # fmt: skip
FRANKFURT = (50.0379, 8.5622)
TOKYO = [(35.5494, 139.7798), (35.6896, 139.7006), (35.7148, 139.7967), (35.6595, 139.7005),
         (35.3192, 139.5467)]  # fmt: skip
KYOTO = [(34.9858, 135.7588), (35.0394, 135.7292), (35.0170, 135.6710), (34.6687, 135.5013)]

START = datetime(2025, 1, 6, tzinfo=UTC)
segments: list[dict] = []
routes: dict[str, list] = json.loads(CACHE.read_text()) if CACHE.exists() else {}


def route(a, b) -> list:
    key = f"{a}{b}"
    if key not in routes:
        url = (
            f"https://router.project-osrm.org/route/v1/driving/{a[1]},{a[0]};{b[1]},{b[0]}"
            "?overview=simplified&geometries=geojson"
        )
        request = urllib.request.Request(url, headers={"User-Agent": "sample-data-script"})
        with urllib.request.urlopen(request, timeout=30) as response:
            line = json.load(response)["routes"][0]["geometry"]["coordinates"]
        routes[key] = [[lat, lng] for lng, lat in line]
        CACHE.write_text(json.dumps(routes))
        time.sleep(1)
    return [tuple(p) for p in routes[key]]


def iso(t: datetime) -> str:
    return t.isoformat(timespec="milliseconds")


def deg(p) -> str:
    return f"{p[0]:.7f}°, {p[1]:.7f}°"


class Traveller:
    def __init__(self) -> None:
        self.now, self.at, self.kind = START, HOME, "INFERRED_HOME"

    def stay_until(self, until: datetime) -> None:
        if until <= self.now:
            until = self.now + timedelta(minutes=20)
        segments.append(
            {
                "startTime": iso(self.now), "endTime": iso(until),
                "visit": {"hierarchyLevel": 0, "topCandidate": {
                    "semanticType": self.kind, "placeLocation": {"latLng": deg(self.at)}}},
            }
        )  # fmt: skip
        self.now = until

    def go(self, to, mode: str, kmh: float, direct: bool = False) -> None:
        line = [self.at, to] if direct else [self.at, *route(self.at, to), to]
        lengths = [km_between(p, q) for p, q in itertools.pairwise(line)]
        total = sum(lengths)
        hours = total / kmh + 0.05
        start, travelled, path = self.now, 0.0, []
        for p, length in zip(line, [0.0, *lengths], strict=True):
            travelled += length
            when = start + timedelta(hours=hours * travelled / max(total, 1e-6))
            wobble = 0 if direct else 0.00012
            spot = (p[0] + rng.gauss(0, wobble), p[1] + rng.gauss(0, wobble))
            path.append({"point": deg(spot), "time": iso(when)})
        end = start + timedelta(hours=hours)
        segments.append({"startTime": iso(start), "endTime": iso(end), "timelinePath": path})
        segments.append(
            {
                "startTime": iso(start), "endTime": iso(end),
                "activity": {
                    "start": {"latLng": deg(self.at)}, "end": {"latLng": deg(to)},
                    "distanceMeters": total * 1000, "topCandidate": {"type": mode}},
            }
        )  # fmt: skip
        self.now, self.at = end, to
        self.kind = {HOME: "INFERRED_HOME", OFFICE: "INFERRED_WORK"}.get(to, "UNKNOWN")


def main() -> None:
    me = Traveller()

    def at(day: datetime, hour: float) -> datetime:
        return day + timedelta(hours=hour + rng.uniform(-0.3, 0.3))

    def explore(day: datetime, spots, mode="IN_SUBWAY", kmh=24.0) -> None:
        for hour, spot in zip((10, 13.5, 17), spots, strict=False):
            me.stay_until(at(day, hour))
            me.go(spot, mode if km_between(me.at, spot) > 2 else "WALKING", kmh)

    def ordinary(day: datetime) -> None:
        if day.weekday() < 5:
            mode = "IN_SUBWAY" if rng.random() < 0.7 else "CYCLING"
            me.stay_until(at(day, 8.5))
            me.go(OFFICE, mode, 26 if mode == "IN_SUBWAY" else 16)
            me.stay_until(at(day, 18))
            if rng.random() < 0.35:
                me.go(rng.choice(list(LISBON.values())), "IN_BUS", 18)
                me.stay_until(at(day, 21.5))
            me.go(HOME, mode, 24)
        elif rng.random() < 0.45:
            me.stay_until(at(day, 9.5))
            me.go(rng.choice(list(DAY_TRIPS.values())), "IN_PASSENGER_VEHICLE", 55)
            me.stay_until(at(day, 17.5))
            me.go(HOME, "IN_PASSENGER_VEHICLE", 50)
        else:
            spot = rng.choice(list(LISBON.values()))
            me.stay_until(at(day, 11))
            me.go(spot, "WALKING" if km_between(HOME, spot) < 4 else "IN_BUS", 5.5)
            me.stay_until(at(day, 16))
            me.go(HOME, "WALKING" if km_between(HOME, spot) < 4 else "IN_BUS", 6)

    def porto(days):
        me.stay_until(at(days[0], 8))
        me.go(PORTO[0], "IN_TRAIN", 125)
        for day in days[:-1]:
            explore(day, PORTO[1:] if day != days[0] else [PORTO[1]], "WALKING", 9)
        me.stay_until(at(days[-1], 16))
        me.go(HOME, "IN_TRAIN", 125)

    def algarve(days):
        me.stay_until(at(days[0], 9))
        me.go(ALGARVE[0], "IN_PASSENGER_VEHICLE", 95)
        for i, day in enumerate(days[1:-1]):
            explore(day, [ALGARVE[1 + i % 3], ALGARVE[0]], "IN_PASSENGER_VEHICLE", 70)
        me.stay_until(at(days[-1], 14))
        me.go(HOME, "IN_PASSENGER_VEHICLE", 95)

    def london(days):
        me.stay_until(at(days[0], 7))
        me.go(AIRPORT, "IN_PASSENGER_VEHICLE", 30)
        me.stay_until(at(days[0], 9.5))
        me.go(LONDON[0], "FLYING", 640, direct=True)
        me.stay_until(me.now + timedelta(minutes=50))
        me.go(LONDON[1], "IN_SUBWAY", 32)
        for day in days[1:-1]:
            explore(day, rng.sample(LONDON[1:], 3))
        me.stay_until(at(days[-1], 13))
        me.go(LONDON[0], "IN_SUBWAY", 32)
        me.stay_until(at(days[-1], 17))
        me.go(AIRPORT, "FLYING", 640, direct=True)
        me.stay_until(me.now + timedelta(minutes=30))
        me.go(HOME, "IN_PASSENGER_VEHICLE", 30)

    def japan(days):
        me.stay_until(at(days[0], 5))
        me.go(AIRPORT, "IN_PASSENGER_VEHICLE", 30)
        me.stay_until(at(days[0], 7))
        me.go(FRANKFURT, "FLYING", 700, direct=True)
        me.stay_until(me.now + timedelta(hours=2.5))
        me.go(TOKYO[0], "FLYING", 780, direct=True)
        me.stay_until(me.now + timedelta(hours=1))
        me.go(TOKYO[1], "IN_TRAIN", 35)
        third = len(days) // 3
        for day in days[2 : third + 2]:
            explore(day, rng.sample(TOKYO[1:], 3))
        me.go(KYOTO[0], "IN_TRAIN", 210)
        for day in days[third + 3 : 2 * third + 2]:
            explore(day, rng.sample(KYOTO, 3))
        me.go(TOKYO[1], "IN_TRAIN", 210)
        for day in days[2 * third + 3 : -1]:
            explore(day, rng.sample(TOKYO[1:], 2))
        me.stay_until(at(days[-1], 0.5))
        me.go(TOKYO[0], "IN_TRAIN", 35)
        me.stay_until(me.now + timedelta(hours=2.5))
        me.go(FRANKFURT, "FLYING", 760, direct=True)
        me.stay_until(me.now + timedelta(hours=2))
        me.go(AIRPORT, "FLYING", 700, direct=True)
        me.stay_until(me.now + timedelta(minutes=40))
        me.go(HOME, "IN_PASSENGER_VEHICLE", 30)

    trips = {60: (porto, 4), 116: (london, 6), 205: (algarve, 9), 283: (japan, 16)}
    day = 0
    while day < 364:
        if day in trips:
            trip, length = trips[day]
            trip([START + timedelta(days=day + i) for i in range(length)])
            day += length
        else:
            ordinary(START + timedelta(days=day))
            day += 1
    me.stay_until(START + timedelta(days=364, hours=20))

    replay = build_replay(parse_export({"semanticSegments": segments}), gazetteer())
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(replay.model_dump_json() + "\n")
    km = math.fsum(t[3] for t in replay.trips)
    size = OUT.stat().st_size / 1024
    print(f"{len(replay.points)} points, {len(replay.trips)} trips, {km:.0f} km, {size:.0f} KB")


if __name__ == "__main__":
    main()
