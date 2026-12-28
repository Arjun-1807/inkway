"""Generate the demo friend at frontend/public/sample-friend.json.

    uv run python scripts/make_friend_sample.py

An invented person living in Porto for the same year as the one in sample.json. They show
the traveller from Lisbon around Porto, join them in the Algarve, and just miss them in
London. The shared stretches are copied from sample.json, a few metres off, as two phones
would log them. Run make_sample.py first if that file changes.
"""

import json
from datetime import UTC, datetime, timedelta

import make_sample as made
from make_sample import OUT, START, Traveller, deg, iso

from app.geo import gazetteer
from app.parsing import parse_export
from app.replay import build_replay

FRIEND_OUT = OUT.with_name("sample-friend.json")
LABELS = [
    "WALKING", "CYCLING", "MOTORCYCLING", "IN_PASSENGER_VEHICLE", "IN_BUS", "IN_SUBWAY",
    "IN_TRAIN", "IN_FERRY", "FLYING",
]  # fmt: skip

# Public landmarks only.
HOME = (41.1496, -8.6110)
OFFICE = (41.1780, -8.5980)
PORTO = [(41.1579, -8.6291), (41.1690, -8.6890), (41.1403, -8.6110), (41.1822, -8.6890)]
DAY_TRIPS = [(41.5503, -8.4200), (41.4425, -8.2918), (40.6405, -8.6538), (41.6932, -8.8329)]
PORTO_AIRPORT = (41.2370, -8.6700)
HEATHROW = (51.4700, -0.4543)
LISBON_HOTEL = (38.7139, -9.1394)
rng = made.rng


def midnight(day: int) -> datetime:
    return START + timedelta(days=day)


class Friend(Traveller):
    def __init__(self, other: dict) -> None:
        super().__init__()
        self.other = other

    def go(self, to, mode, kmh, direct=False) -> None:
        super().go(to, mode, kmh, direct)
        self.kind = {HOME: "INFERRED_HOME", OFFICE: "INFERRED_WORK"}.get(to, "UNKNOWN")

    def tag_along(self, since: datetime, until: datetime) -> None:
        """Do whatever the other person did, logged by a different phone."""
        zero = datetime.fromtimestamp(self.other["start"], UTC)
        a, b = (since - zero).total_seconds(), (until - zero).total_seconds()

        def when(t: float) -> datetime:
            return zero + timedelta(seconds=t)

        def near(lat: float, lng: float):
            return (lat + rng.gauss(0, 0.0002), lng + rng.gauss(0, 0.0002))

        first = next(p for p in reversed(self.other["points"]) if p[0] <= a)
        self.stay_until(since - timedelta(minutes=40))
        self.go(near(*first[1:3]), "IN_PASSENGER_VEHICLE", 25)
        self.stay_until(max(since, self.now + timedelta(minutes=1)))
        a = (self.now - zero).total_seconds()

        for start, end, place in self.other["stays"]:
            if start < b and end > a:
                lat, lng, *_ = self.other["places"][place]
                visit = {"topCandidate": {"placeLocation": {"latLng": deg(near(lat, lng))}}}
                made.segments.append(
                    {
                        "startTime": iso(when(max(start, a))), "endTime": iso(when(min(end, b))),
                        "visit": visit,
                    }
                )  # fmt: skip
        for start, end, mode, km in self.other["trips"]:
            if a <= start and end <= b:
                activity = {"distanceMeters": km * 1000, "topCandidate": {"type": LABELS[mode]}}
                made.segments.append(
                    {"startTime": iso(when(start)), "endTime": iso(when(end)), "activity": activity}
                )
        inside = [p for p in self.other["points"] if a <= p[0] <= b]
        path = [
            {"point": deg(near(p[1], p[2])), "time": iso(when(p[0] + rng.uniform(-20, 20)))}
            for p in inside
        ]
        made.segments.append(
            {"startTime": iso(self.now), "endTime": iso(until), "timelinePath": path}
        )
        self.now, self.at, self.kind = until, inside[-1][1:3], "UNKNOWN"


def main() -> None:
    made.HOME, made.OFFICE = HOME, OFFICE
    made.segments.clear()
    rng.seed(11)
    other = json.loads(OUT.read_text())
    me = Friend(other)

    def at(day: int, hour: float) -> datetime:
        return midnight(day) + timedelta(hours=hour + rng.uniform(-0.3, 0.3))

    def where_other_was(moment: datetime):
        t = moment.timestamp() - other["start"]
        return next(p for p in reversed(other["points"]) if p[0] <= t)[1:3]

    def ordinary(day: int) -> None:
        if midnight(day).weekday() < 5:
            me.stay_until(at(day, 8.8))
            me.go(OFFICE, "IN_SUBWAY", 24)
            me.stay_until(at(day, 17.8))
            if rng.random() < 0.3:
                me.go(rng.choice(PORTO), "IN_BUS", 18)
                me.stay_until(at(day, 21))
            me.go(HOME, "IN_SUBWAY", 22)
        elif rng.random() < 0.4:
            me.stay_until(at(day, 10))
            me.go(rng.choice(DAY_TRIPS), "IN_TRAIN", 60)
            me.stay_until(at(day, 17))
            me.go(HOME, "IN_TRAIN", 60)
        else:
            me.stay_until(at(day, 11))
            me.go(rng.choice(PORTO), "CYCLING", 14)
            me.stay_until(at(day, 15.5))
            me.go(HOME, "CYCLING", 14)

    def show_around(day: int) -> None:
        me.tag_along(midnight(day) + timedelta(hours=10), midnight(day) + timedelta(hours=21))
        me.go(HOME, "IN_PASSENGER_VEHICLE", 25)

    def algarve(day: int) -> None:
        me.stay_until(at(day, 17))
        me.go(LISBON_HOTEL, "IN_TRAIN", 125)
        me.tag_along(
            midnight(day + 1) + timedelta(hours=8), midnight(day + 9) + timedelta(hours=20)
        )
        me.stay_until(at(day + 10, 10))
        me.go(HOME, "IN_TRAIN", 125)

    def london(day: int) -> None:
        """Two days in the same city, never knowing."""
        me.stay_until(at(day, 7))
        me.go(PORTO_AIRPORT, "IN_PASSENGER_VEHICLE", 30)
        me.stay_until(at(day, 9.5))
        me.go(HEATHROW, "FLYING", 640, direct=True)
        me.stay_until(me.now + timedelta(minutes=50))
        me.go((51.5560, -0.2796), "IN_SUBWAY", 32)
        me.stay_until(at(day + 1, 11))
        lat, lng = where_other_was(midnight(day + 1) + timedelta(hours=15))
        me.go((lat + 0.0036, lng + 0.0010), "IN_SUBWAY", 24)
        me.stay_until(at(day + 1, 16))
        me.go((51.5560, -0.2796), "IN_SUBWAY", 24)
        me.stay_until(at(day + 2, 12))
        me.go(HEATHROW, "IN_SUBWAY", 32)
        me.stay_until(at(day + 2, 16))
        me.go(PORTO_AIRPORT, "FLYING", 640, direct=True)
        me.stay_until(me.now + timedelta(minutes=30))
        me.go(HOME, "IN_PASSENGER_VEHICLE", 30)

    plans = {61: (show_around, 1), 62: (show_around, 1), 117: (london, 3), 204: (algarve, 11)}
    day = 0
    while day < 364:
        plan, length = plans.get(day, (ordinary, 1))
        plan(day)
        day += length
    me.stay_until(midnight(364) + timedelta(hours=20))

    replay = build_replay(parse_export({"semanticSegments": made.segments}), gazetteer())
    FRIEND_OUT.write_text(replay.model_dump_json() + "\n")
    size = FRIEND_OUT.stat().st_size / 1024
    print(f"{len(replay.points)} points, {len(replay.trips)} trips, {size:.0f} KB")


if __name__ == "__main__":
    main()
