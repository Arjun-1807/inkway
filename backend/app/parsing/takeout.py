"""Older Google Takeout exports: 'Semantic Location History', one file per month."""

from typing import Any

from .common import (
    Activity,
    Export,
    Visit,
    as_dict,
    as_list,
    parse_time,
    place_kind,
    to_float,
    valid_coord,
)


def _coord(value: Any) -> tuple[float, float] | None:
    value = as_dict(value)
    lat = value.get("latitudeE7", value.get("latE7"))
    lng = value.get("longitudeE7", value.get("lngE7"))
    if lat is None or lng is None:
        return None
    return valid_coord(to_float(lat) / 1e7, to_float(lng) / 1e7)


def _time(value: dict, key: str) -> float | None:
    """Files from before 2022 hold epoch milliseconds under '<key>Ms'."""
    if (at := parse_time(value.get(key))) is not None:
        return at
    return to_float(value.get(f"{key}Ms")) / 1000 or None


def parse(objects: list) -> Export:
    export = Export("takeout")
    approximate: list[tuple[float, tuple[float, float]]] = []

    for item in objects:
        item = as_dict(item)

        if visit := as_dict(item.get("placeVisit")):
            duration, location = as_dict(visit.get("duration")), as_dict(visit.get("location"))
            start, end = _time(duration, "startTimestamp"), _time(duration, "endTimestamp")
            coord = _coord(location)
            if start is not None and coord:
                end = max(start, end or start)
                kind = place_kind(location.get("semanticType"))
                export.visits.append(Visit(start, end, *coord, kind, False))

        if segment := as_dict(item.get("activitySegment")):
            duration = as_dict(segment.get("duration"))
            start, end = _time(duration, "startTimestamp"), _time(duration, "endTimestamp")
            if start is None:
                continue
            end = max(start, end or start)
            label = segment.get("activityType")
            export.activities.append(
                Activity(
                    start,
                    end,
                    label if isinstance(label, str) else None,
                    max(0.0, to_float(segment.get("distance")) / 1000),
                )
            )
            timed = False
            for point in as_list(as_dict(segment.get("simplifiedRawPath")).get("points")):
                at, coord = _time(as_dict(point), "timestamp"), _coord(point)
                if at is not None and coord:
                    export.points[at] = coord
                    timed = True

            ends = [(start, segment.get("startLocation")), (end, segment.get("endLocation"))]
            if not timed:
                # Waypoints have no times, so spread them evenly over the trip.
                waypoints = as_list(as_dict(segment.get("waypointPath")).get("waypoints"))
                step = (end - start) / (len(waypoints) + 1)
                ends += [(start + step * i, w) for i, w in enumerate(waypoints, 1)]
            approximate += [(at, coord) for at, where in ends if (coord := _coord(where))]

    for at, coord in approximate:
        export.points.setdefault(at, coord)
    return export
