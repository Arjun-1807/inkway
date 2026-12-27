"""Exports made on the phone, which is the only kind Google Maps offers since 2024.

Android writes an object with `semanticSegments`; iPhone writes a bare list. The
entries are close enough to share one reader:

    Android  "latLng": "12.97°, 77.59°"    path points carry an absolute `time`
    iPhone   "start": "geo:12.97,77.59"    path points carry minutes since the start
"""

from typing import Any

from .common import (
    Activity,
    Export,
    Source,
    Visit,
    as_dict,
    as_list,
    parse_latlng,
    parse_time,
    place_kind,
    to_float,
)


def _coord(value: Any) -> tuple[float, float] | None:
    return parse_latlng(value.get("latLng") if isinstance(value, dict) else value)


def parse(segments: list, source: Source) -> Export:
    export = Export(source)
    trip_ends: list[tuple[float, tuple[float, float]]] = []

    for segment in segments:
        segment = as_dict(segment)
        start, end = parse_time(segment.get("startTime")), parse_time(segment.get("endTime"))
        if start is None:
            continue
        if end is None or end < start:
            end = start

        for step in as_list(segment.get("timelinePath")):
            step = as_dict(step)
            at = parse_time(step.get("time"))
            if at is None:
                at = start + to_float(step.get("durationMinutesOffsetFromStartTime")) * 60
            if coord := parse_latlng(step.get("point")):
                export.points[at] = coord

        if activity := as_dict(segment.get("activity")):
            label = as_dict(activity.get("topCandidate")).get("type")
            export.activities.append(
                Activity(
                    start,
                    end,
                    label.upper().replace(" ", "_") if isinstance(label, str) else None,
                    max(0.0, to_float(activity.get("distanceMeters")) / 1000),
                )
            )
            for at, where in ((start, activity.get("start")), (end, activity.get("end"))):
                if coord := _coord(where):
                    trip_ends.append((at, coord))

        if visit := as_dict(segment.get("visit")):
            top = as_dict(visit.get("topCandidate"))
            if coord := _coord(top.get("placeLocation")):
                export.visits.append(
                    Visit(
                        start,
                        end,
                        *coord,
                        place_kind(top.get("semanticType")),
                        to_float(visit.get("hierarchyLevel")) > 0,
                    )
                )

    # Trip ends sharpen where a journey starts and stops, but a real fix wins.
    for at, coord in trip_ends:
        export.points.setdefault(at, coord)
    return export
