import { describe, expect, it } from "vitest";
import type { Replay } from "@/replay/types";
import { distance, ranges, usesMiles } from "./format";
import { prepare, PrepareError } from "./prepare";

const segment = {
  startTime: "2025-03-01T08:00:00Z",
  endTime: "2025-03-01T09:00:00Z",
  visit: {
    hierarchyLevel: 0,
    probability: 0.9,
    topCandidate: {
      placeId: "secret-place-id",
      semanticType: "SEARCHED_ADDRESS",
      placeLocation: { latLng: "38.7°, -9.1°" },
    },
  },
};

describe("prepare", () => {
  it("removes everything the map doesn't need", () => {
    const out = JSON.stringify(
      prepare([
        {
          semanticSegments: [segment],
          rawSignals: [{ wifiScan: { devicesRecords: [{ mac: "aa:bb:cc" }] } }],
          userLocationProfile: { frequentPlaces: [{ label: "HOME" }] },
        },
      ]),
    );
    expect(out).toContain("38.7°, -9.1°");
    for (const secret of ["aa:bb:cc", "secret-place-id", "SEARCHED_ADDRESS", "frequentPlaces", "probability"]) {
      expect(out).not.toContain(secret);
    }
  });

  it("keeps iPhone exports as a list", () => {
    const path = { startTime: "a", endTime: "b", timelinePath: [{ point: "geo:1,2", durationMinutesOffsetFromStartTime: "5" }] };
    expect(prepare([[path]])).toEqual([path]);
  });

  it("joins monthly Takeout files", () => {
    const month = (n: number) => ({
      timelineObjects: [{ placeVisit: { location: { latitudeE7: n, longitudeE7: 1, address: "1 Home St" }, duration: {} } }],
    });
    const out = prepare([month(1), month(2)]) as { timelineObjects: unknown[] };
    expect(out.timelineObjects).toHaveLength(2);
    expect(JSON.stringify(out)).not.toContain("Home St");
  });

  it.each([
    ["a random file", [{ hello: 1 }], /isn't a Google Timeline/],
    ["null", [null], /isn't a Google Timeline/],
    ["Records.json", [{ locations: [] }], /raw GPS log/],
    ["mixed kinds", [{ semanticSegments: [segment] }, { timelineObjects: [{}] }], /two different kinds/],
  ])("explains what's wrong with %s", (_, files, message) => {
    expect(() => prepare(files)).toThrow(PrepareError);
    expect(() => prepare(files)).toThrow(message);
  });
});

describe("format", () => {
  it("uses miles where people do", () => {
    expect([usesMiles("en-US"), usesMiles("en-GB"), usesMiles("en-IN"), usesMiles("de"), usesMiles("??")]).toEqual([
      true, true, false, false, false,
    ]);
    expect(distance(5, "de", "km")).toEqual({ value: "5", unit: "km" });
    expect(distance(1000, "en-US", "mi")).toEqual({ value: "621", unit: "mi" });
  });

  it("offers the last year first, but only for long histories", () => {
    const start = Date.UTC(2022, 5, 1) / 1000;
    const day = 86400;
    const make = (days: number) =>
      ({ start, end: days * day, zones: [[0, 0]], points: Array.from({ length: days }, (_, d) => [d * day, 0, 0, -1]) }) as unknown as Replay;
    expect(ranges(make(1200)).map((r) => r.label)).toEqual(["Last 12 months", "2025", "2024", "2023", "2022", "Everything"]);
    expect(ranges(make(365)).map((r) => r.label)).toEqual(["Everything", "2023", "2022"]);
    expect(ranges(make(90)).map((r) => r.label)).toEqual(["Everything"]);
  });
});
