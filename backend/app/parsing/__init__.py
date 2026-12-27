"""Work out which kind of export this is and normalise it."""

from typing import Any

from ..errors import ExportError
from . import device, takeout
from .common import Export

__all__ = ["Export", "parse_export"]


def parse_export(data: Any) -> Export:
    if isinstance(data, dict) and isinstance(data.get("semanticSegments"), list):
        export = device.parse(data["semanticSegments"], "android")
    elif isinstance(data, dict) and isinstance(data.get("timelineObjects"), list):
        export = takeout.parse(data["timelineObjects"])
    elif isinstance(data, list) and any(isinstance(x, dict) and "startTime" in x for x in data):
        export = device.parse(data, "ios")
    elif isinstance(data, dict) and isinstance(data.get("locations"), list):
        raise ExportError(
            "raw_records",
            "This is Records.json, the raw GPS log. Export your Timeline from the Google Maps "
            "app instead, or use the monthly files in Semantic Location History.",
        )
    else:
        raise ExportError(
            "unrecognised_format",
            "This JSON file isn't a Google Timeline export. Look for a file named Timeline.json "
            "or location-history.json.",
        )

    if export.empty:
        raise ExportError(
            "no_locations",
            "This export has no places or trips in it. Check that Timeline is turned on in "
            "Google Maps, then export again.",
        )
    return export
