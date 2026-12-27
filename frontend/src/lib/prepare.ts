/**
 * Cut an export down to what the map needs, before anything leaves the device.
 *
 * A phone export also holds Wi-Fi scans with the MAC addresses of nearby routers, sensor
 * readings, Google place IDs and guesses about your habits. None of that is uploaded.
 */

export class PrepareError extends Error {}

type Json = Record<string, unknown>;

const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Copy only the named keys, skipping any that are missing. */
function pick(source: unknown, ...keys: string[]): Json {
  const from = obj(source);
  return Object.fromEntries(keys.filter((k) => from[k] !== undefined).map((k) => [k, from[k]]));
}

/** Home and work shape the map. Other labels, such as searched addresses, stay here. */
function placeLabel(value: unknown): string | undefined {
  return typeof value === "string" && /home|work/i.test(value) ? value : undefined;
}

function deviceSegment(value: unknown): Json {
  const segment = obj(value);
  const out = pick(segment, "startTime", "endTime");
  if (segment.timelinePath) {
    out.timelinePath = list(segment.timelinePath).map((p) =>
      pick(p, "point", "time", "durationMinutesOffsetFromStartTime"),
    );
  }
  if (segment.activity) {
    out.activity = {
      ...pick(segment.activity, "start", "end", "distanceMeters"),
      topCandidate: pick(obj(segment.activity).topCandidate, "type"),
    };
  }
  if (segment.visit) {
    const top = obj(obj(segment.visit).topCandidate);
    out.visit = {
      ...pick(segment.visit, "hierarchyLevel"),
      topCandidate: { ...pick(top, "placeLocation"), semanticType: placeLabel(top.semanticType) },
    };
  }
  return out;
}

function takeoutObject(value: unknown): Json {
  const { placeVisit, activitySegment } = obj(value);
  const out: Json = {};
  const at = (v: unknown) => pick(v, "latitudeE7", "longitudeE7");
  if (placeVisit) {
    const { location, duration } = obj(placeVisit);
    out.placeVisit = {
      location: { ...at(location), semanticType: placeLabel(obj(location).semanticType) },
      duration,
    };
  }
  if (activitySegment) {
    const s = obj(activitySegment);
    out.activitySegment = {
      ...pick(s, "duration", "distance", "activityType"),
      startLocation: at(s.startLocation),
      endLocation: at(s.endLocation),
      waypointPath: {
        waypoints: list(obj(s.waypointPath).waypoints).map((p) => pick(p, "latE7", "lngE7")),
      },
      simplifiedRawPath: {
        points: list(obj(s.simplifiedRawPath).points).map((p) =>
          pick(p, "latE7", "lngE7", "timestamp", "timestampMs"),
        ),
      },
    };
  }
  return out;
}

/** Trim one or more parsed files and join them. Old Takeouts come as a file per month. */
export function prepare(files: unknown[]): unknown {
  const device: Json[] = [];
  const takeout: Json[] = [];
  let ios = false;
  for (const file of files) {
    const { semanticSegments, timelineObjects, locations } = obj(file);
    if (Array.isArray(semanticSegments)) {
      for (const s of semanticSegments) device.push(deviceSegment(s));
    } else if (Array.isArray(timelineObjects)) {
      for (const o of timelineObjects) takeout.push(takeoutObject(o));
    } else if (Array.isArray(file) && file.some((s) => obj(s).startTime)) {
      ios = true;
      for (const s of file) device.push(deviceSegment(s));
    } else if (Array.isArray(locations)) {
      throw new PrepareError(
        "This is Records.json, the raw GPS log. Export your Timeline from the Google Maps app instead, or choose the monthly files in Semantic Location History.",
      );
    } else {
      throw new PrepareError(
        "This isn't a Google Timeline export. Look for a file named Timeline.json or location-history.json.",
      );
    }
  }
  if (device.length && takeout.length) {
    throw new PrepareError("These files come from two different kinds of export. Upload one kind at a time.");
  }
  if (takeout.length) return { timelineObjects: takeout };
  return ios ? device : { semanticSegments: device };
}
