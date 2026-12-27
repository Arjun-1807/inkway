import pytest

from app.errors import ExportError
from app.parsing import parse_export
from app.parsing.common import parse_latlng

from .builders import LISBON, T0, activity, android, iso, path, visit


def test_android():
    export = parse_export(
        android(
            visit(0, 60, LISBON, "INFERRED_HOME"),
            activity(60, 80, LISBON, (38.73, -9.14), "WALKING", 900.5),
            path((60, LISBON), (70, (38.725, -9.139))),
        )
    )
    assert export.source == "android"
    assert export.visits[0].kind == "home"
    assert export.activities[0].km == pytest.approx(0.9005)
    assert len(export.points) == 3


def test_iphone_strings_and_offsets():
    export = parse_export(
        [
            {
                "startTime": "2025-03-01T08:00:00.000+01:00",
                "endTime": "2025-03-01T10:00:00.000+01:00",
                "timelinePath": [
                    {"durationMinutesOffsetFromStartTime": "15", "point": "geo:38.72,-9.13"}
                ],
            },
            {
                "startTime": iso(0),
                "endTime": iso(30),
                "activity": {
                    "start": "geo:38.72,-9.13",
                    "end": "geo:38.75,-9.13",
                    "distanceMeters": "3300.5",
                    "topCandidate": {"type": "in passenger vehicle"},
                },
            },
            {
                "startTime": iso(30),
                "endTime": iso(90),
                "visit": {
                    "hierarchyLevel": "1",
                    "topCandidate": {"semanticType": "Work", "placeLocation": "geo:38.75,-9.13"},
                },
            },
        ]
    )
    assert export.source == "ios"
    assert T0.timestamp() - 3600 + 15 * 60 in export.points
    assert export.activities[0].label == "IN_PASSENGER_VEHICLE"
    assert export.visits[0].kind == "work" and export.visits[0].nested


def test_takeout_new_and_old_timestamps():
    ms = int(T0.timestamp() * 1000)
    export = parse_export(
        {
            "timelineObjects": [
                {
                    "placeVisit": {
                        "location": {
                            "latitudeE7": 387223000,
                            "longitudeE7": -91393000,
                            "semanticType": "TYPE_HOME",
                        },
                        "duration": {"startTimestampMs": str(ms), "endTimestampMs": str(ms + 6e5)},
                    }
                },
                {
                    "activitySegment": {
                        "startLocation": {"latitudeE7": 387223000, "longitudeE7": -91393000},
                        "endLocation": {"latitudeE7": 387523000, "longitudeE7": -91393000},
                        "duration": {"startTimestamp": iso(10), "endTimestamp": iso(40)},
                        "distance": 3300,
                        "activityType": "CYCLING",
                        "waypointPath": {
                            "waypoints": [
                                {"latE7": 387323000, "lngE7": -91393000},
                                {"latE7": 387423000, "lngE7": -91393000},
                            ]
                        },
                    }
                },
            ]
        }
    )
    assert export.visits[0].kind == "home"
    start = T0.timestamp()
    assert sorted(export.points) == [start + m * 60 for m in (10, 20, 30, 40)]


@pytest.mark.parametrize(
    ("data", "code"),
    [
        ({"locations": [{"latitudeE7": 1}]}, "raw_records"),
        ({"hello": "world"}, "unrecognised_format"),
        ([], "unrecognised_format"),
        ("text", "unrecognised_format"),
        ({"semanticSegments": []}, "no_locations"),
        ({"semanticSegments": [None, 3, {"startTime": "nope"}, {"startTime": 4}]}, "no_locations"),
    ],
)
def test_unusable_files_say_why(data, code):
    with pytest.raises(ExportError) as err:
        parse_export(data)
    assert err.value.code == code


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("12.5°, -77.25°", (12.5, -77.25)),
        ("geo:12.5,-77.25", (12.5, -77.25)),
        ("0.0°, 0.0°", None),
        ("95.0°, 10.0°", None),
        ("", None),
        (None, None),
    ],
)
def test_parse_latlng(text, expected):
    assert parse_latlng(text) == expected
