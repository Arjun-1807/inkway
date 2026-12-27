"""Small made-up exports. Never paste a real one in here."""

from datetime import UTC, datetime, timedelta

LISBON = (38.7223, -9.1393)
PORTO = (41.1496, -8.6110)
TOKYO = (35.6812, 139.7671)
DUBAI = (25.2532, 55.3657)
T0 = datetime(2025, 3, 1, 8, tzinfo=UTC)


def iso(minutes: float) -> str:
    return (T0 + timedelta(minutes=minutes)).isoformat(timespec="milliseconds")


def deg(p):
    return f"{p[0]:.7f}°, {p[1]:.7f}°"


def path(*steps):
    """steps: (minutes, coord)"""
    return {
        "startTime": iso(steps[0][0]),
        "endTime": iso(steps[-1][0]),
        "timelinePath": [{"point": deg(p), "time": iso(m)} for m, p in steps],
    }


def visit(start, end, p, kind="UNKNOWN", level=0):
    return {
        "startTime": iso(start),
        "endTime": iso(end),
        "visit": {
            "hierarchyLevel": level,
            "topCandidate": {
                "semanticType": kind, "placeLocation": {"latLng": deg(p)},
            },
        },
    }  # fmt: skip


def activity(start, end, a, b, label, metres):
    return {
        "startTime": iso(start),
        "endTime": iso(end),
        "activity": {
            "start": {"latLng": deg(a)},
            "end": {"latLng": deg(b)},
            "distanceMeters": metres,
            "topCandidate": {"type": label},
        },
    }


def android(*segments):
    return {"semanticSegments": list(segments), "rawSignals": [], "userLocationProfile": {}}


def near(p, north_km=0.0, east_km=0.0):
    return p[0] + north_km / 111.2, p[1] + east_km / 87
