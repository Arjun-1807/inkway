import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { gifMoments } from "./record";
import { blend, Camera, CLOSING_SECONDS, planShots, type Viewport } from "./camera";
import { flightArc, lastAtOrBefore, nearestCopy, project, unproject } from "./geo";
import { Model, totalsFor } from "./model";
import { FLIGHT, MODES, STILL } from "./modes";
import { Player, type Frame } from "./player";
import type { Replay } from "./types";

const sample: Replay = JSON.parse(readFileSync(new URL("../../public/sample.json", import.meta.url), "utf8"));
const model = new Model(sample);
const wide: Viewport = { width: 1280, height: 720, padding: { top: 50, right: 60, bottom: 130, left: 330 } };
const tall: Viewport = { width: 400, height: 720, padding: { top: 150, right: 20, bottom: 270, left: 20 } };

describe("geo", () => {
  it("projects there and back", () => {
    const p = project(35.6, 139.7);
    const back = unproject(p.x, p.y);
    expect(back.lat).toBeCloseTo(35.6, 9);
    expect(back.lng).toBeCloseTo(139.7, 9);
  });

  it("finds the entry in force at a time", () => {
    expect([0, 1, 2.5, 9].map((v) => lastAtOrBefore([1, 2, 3], v))).toEqual([-1, 0, 1, 2]);
  });

  it("flies across the Pacific, not back over Europe", () => {
    const arc = flightArc(35.55, 139.78, 33.94, -118.4);
    expect(arc[arc.length - 1].x - arc[0].x).toBeGreaterThan(0.2);
    expect(arc[arc.length - 1].x - arc[0].x).toBeLessThan(0.35);
  });
});

describe("gif", () => {
  it.each([3, 14.5, 66, 200])("covers a %s second replay from start to end", (duration) => {
    const moments = gifMoments(duration);
    expect(moments[0]).toBe(0);
    expect(moments.at(-1)).toBeCloseTo(duration);
    expect(moments.length).toBeLessThanOrEqual(160);
  });
});

describe("clock", () => {
  it("runs forwards and inverts", () => {
    let previous = -1;
    for (let s = 0; s <= model.clock.duration; s += 0.25) {
      const real = model.clock.toReal(s);
      expect(real).toBeGreaterThan(previous);
      expect(model.clock.toPlay(real)).toBeCloseTo(s, 5);
      previous = real;
    }
  });

  it("gives every flight time to be seen", () => {
    expect(model.flights).toHaveLength(6);
    for (const { from } of model.flights) {
      expect(model.at[from + 1] - model.at[from]).toBeGreaterThan(0.8);
    }
  });
});

describe("model", () => {
  it("adds up to the same totals as the trips", () => {
    const km = sample.trips.reduce((sum, t) => sum + t[3], 0);
    const end = model.statsAt(model.clock.duration);
    expect(end.km).toBeCloseTo(km, 3);
    expect(end.trips).toBe(sample.trips.length);
    expect(end.places).toBe(model.places.length);
    // Germany was only a change of planes.
    expect(model.countries.sort()).toEqual(["GB", "JP", "PT"]);
  });

  it("starts a shorter range where the person already was", () => {
    const from = 100 * 86400;
    const part = new Model(sample, from, from + 30 * 86400);
    expect(part.mode[0]).toBe(STILL);
    expect(part.at[0]).toBe(0);
    expect(part.statsAt(part.clock.duration).days).toBe(31);
    expect(part.statsAt(0).km).toBe(0);
  });

  it("copes with a range that opens mid-flight", () => {
    const landing = sample.points.findIndex((p) => p[3] === FLIGHT);
    const middle = (sample.points[landing - 1][0] + sample.points[landing][0]) / 2;
    const part = new Model(sample, middle, middle + 5 * 86400);
    expect(part.flights.every((f) => f.from > 0)).toBe(true);
    expect([part.lat[0], part.lng[0]]).toEqual(sample.points[landing].slice(1, 3));
  });

  it("counts cities and countries even when no visits were recorded", () => {
    const routes = new Model({ ...sample, stays: [] });
    expect(routes.countries).toEqual(expect.arrayContaining(["PT", "GB", "JP"]));
    expect(routes.cities.map((c) => c.name)).toContain("Lisbon");
  });

  it("waits at the first point until it's reached", () => {
    // The sample opens with a night at home, then sets off by metro. Flying off is the other way to start.
    const flying = { ...sample, points: sample.points.map((p, i) => (i === 1 ? [p[0], 41.15, -8.61, FLIGHT] : p)) } as Replay;
    for (const m of [model, new Model(flying)]) {
      expect(m.at[0]).toBeGreaterThan(0);
      for (const s of [0, m.at[0] / 2]) expect(m.headAt(s)).toEqual({ x: m.x[0], y: m.y[0], mode: STILL });
    }
  });

  it("copes with a single point", () => {
    const one = new Model({ ...sample, end: 10, points: [[0, 1, 2, STILL]], trips: [], stays: [] });
    expect(one.headAt(1).mode).toBe(STILL);
    expect(planShots(one).length).toBeGreaterThan(0);
  });
});

describe("showing one way of travelling", () => {
  const FOOT = 0;
  const open = (recording = false) => {
    let frame!: Frame;
    const container = { clientWidth: 1280, clientHeight: 720 } as HTMLElement;
    const player = new Player({
      container,
      replay: sample,
      interactive: false,
      recording,
      padding: () => wide.padding,
      onFrame: (f) => (frame = f),
      onError: () => {},
    });
    return { player, frame: () => frame };
  };

  it("counts each one separately", () => {
    const end = model.statsAt(model.clock.duration);
    const parts = MODES.map((_, i) => totalsFor(end, i));
    expect(parts.reduce((n, p) => n + p.trips, 0)).toBe(end.trips);
    expect(parts.reduce((n, p) => n + p.km, 0)).toBeCloseTo(end.km, 3);
  });

  it("shows all of its routes before playing, then what's been travelled so far", () => {
    const { player, frame } = open();
    player.setOnly(FOOT);
    const all = totalsFor(model.statsAt(model.clock.duration), FOOT).km;
    expect(frame()).toMatchObject({ only: FOOT, overview: true, ended: false, seconds: 0 });
    expect(totalsFor(frame().stats, FOOT).km).toBeCloseTo(all, 6);
    player.seek(player.duration / 2);
    expect(frame()).toMatchObject({ only: FOOT, overview: false });
    expect(totalsFor(frame().stats, FOOT).km).toBeLessThan(all);
    player.setOnly(null);
    expect(frame()).toMatchObject({ only: null, overview: false, seconds: player.duration / 2 });
    player.seek(player.duration);
    player.setOnly(FLIGHT);
    expect(frame()).toMatchObject({ only: FLIGHT, overview: true, ended: true });
  });

  it("records from an empty map, not from the overview", () => {
    const { player, frame } = open(true);
    player.setOnly(FOOT);
    expect(frame().overview).toBe(false);
  });

  it("goes back to everything when the new dates have none of it", () => {
    const { player, frame } = open();
    player.setOnly(FLIGHT);
    const first = model.flights[0].from;
    player.setRange(0, sample.points[first][0] - 86400);
    expect(frame().only).toBeNull();
  });

  it("ends on a shot that fits its routes", () => {
    const width = (only: number | null) => {
      const { bounds } = planShots(model, only).at(-1)!;
      return bounds.x1 - bounds.x0;
    };
    const local = MODES.findIndex((m, i) => i !== FLIGHT && model.mode.includes(i) && width(i) < width(null) / 2);
    expect(local).toBeGreaterThanOrEqual(0);
    expect(planShots(model, local)).toHaveLength(planShots(model).length);
  });
});

describe("camera", () => {
  const shots = planShots(model);

  it("covers the whole replay without gaps", () => {
    expect(shots[0].start).toBe(0);
    for (let i = 1; i < shots.length; i++) expect(shots[i].start).toBeCloseTo(shots[i - 1].end, 9);
    expect(shots[shots.length - 1].end).toBeCloseTo(model.clock.duration + CLOSING_SECONDS, 9);
  });

  it.each([["wide", wide], ["tall", tall]])("never jumps between frames (%s)", (_, viewport) => {
    const camera = new Camera(shots);
    camera.layout(viewport);
    let a = camera.viewAt(0);
    for (let s = 1 / 60; s < model.clock.duration + CLOSING_SECONDS; s += 1 / 60) {
      const b = camera.viewAt(s);
      const pixels = Math.hypot(nearestCopy(b.x, a.x) - a.x, b.y - a.y) * 512 * 2 ** Math.min(a.zoom, b.zoom);
      expect(pixels).toBeLessThan(Math.max(viewport.width, viewport.height) * 0.15);
      expect(Math.abs(b.zoom - a.zoom)).toBeLessThan(0.6);
      a = b;
    }
  });

  it("holds perfectly still in the middle of a shot", () => {
    const camera = new Camera(shots);
    camera.layout(wide);
    for (const { start, end } of shots.filter((s) => s.end - s.start > 3)) {
      expect(camera.viewAt(start + 1.3)).toEqual(camera.viewAt(end - 1));
    }
  });

  it("moves in after landing without sliding sideways", () => {
    // Anything at the fixed point of the zoom must stay on the same pixel throughout.
    const from = { x: 0.5, y: 0.4, zoom: 3 };
    const to = { x: 0.52, y: 0.41, zoom: 11 };
    const [wa, wb] = [2 ** -from.zoom, 2 ** -to.zoom];
    const fixed = (to.x * wa - from.x * wb) / (wa - wb);
    const pixel = (t: number) => {
      const v = blend(from, to, t, 1e9);
      return (fixed - v.x) * 512 * 2 ** v.zoom;
    };
    for (const t of [0.1, 0.35, 0.5, 0.8, 1]) expect(pixel(t)).toBeCloseTo(pixel(0), 3);
  });

  it.each([["wide", wide], ["tall", tall]])("keeps the traveller on screen (%s)", (_, viewport) => {
    const camera = new Camera(shots);
    camera.layout(viewport);
    let outside = 0;
    let frames = 0;
    for (let s = 0; s < model.clock.duration; s += 1 / 20) {
      const view = camera.viewAt(s);
      const head = model.headAt(s);
      const world = 512 * 2 ** view.zoom;
      const dx = Math.abs(nearestCopy(head.x, view.x) - view.x) * world;
      const dy = Math.abs(head.y - view.y) * world;
      frames++;
      if (dx > viewport.width / 2 || dy > viewport.height / 2) outside++;
    }
    expect(outside / frames).toBeLessThan(0.01);
  });
});

describe("sign", () => {
  it("names the place just reached, not the one the flight left", () => {
    for (const { from } of model.flights) {
      const landed = model.at[from + 1] + 0.01;
      expect(model.signAt(landed).city).toEqual(model.whereAt(sampleTime(landed)).city);
    }
  });
});

const sampleTime = (seconds: number) => model.clock.toReal(seconds);
