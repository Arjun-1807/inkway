import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Camera, CLOSING_SECONDS, type Viewport } from "./camera";
import { GroupPlayer, planGroup, soFar, type GroupFrame } from "./group";
import { nearestCopy } from "./geo";
import { FLIGHT, STILL } from "./modes";
import { align, findTogether, Track } from "./together";
import type { Replay } from "./types";

const HOUR = 3600;
const DAY = 86400;
const CAR = 3;
const EPOCH = 1_750_000_000 - (1_750_000_000 % DAY);

type Spot = [number, number];
const HOME_A: Spot = [10, 20];
const HOME_B: Spot = [10.2, 20.2]; // 31 km away
const CAFE: Spot = [10.1, 20.1];
const BEACH: Spot = [15, 25]; // far from both

const north = ([lat, lng]: Spot, km: number): Spot => [lat + km / 111.2, lng];

/** Someone who is at home except for these visits, given in hours. */
function person(home: Spot, visits: [from: number, to: number, where: Spot][], days = 20): Replay {
  const stays: [number, number, Spot][] = [];
  let now = 0;
  for (const [from, to, where] of visits) {
    if (from > now) stays.push([now, from - 0.5, home]);
    stays.push([from, to, where]);
    now = to + 0.5;
  }
  stays.push([now, days * 24, home]);
  const points: Replay["points"] = stays.flatMap(([from, to, [lat, lng]], i) => [
    [from * HOUR, lat, lng, i ? CAR : STILL],
    [to * HOUR, lat, lng, STILL],
  ]);
  return {
    version: 1,
    source: "android",
    start: EPOCH,
    end: days * DAY,
    modes: [],
    points,
    trips: [],
    stays: stays.map(([from, to], i) => [from * HOUR, to * HOUR, i]),
    places: stays.map(([, , [lat, lng]]) => [lat, lng, 0, null]),
    cities: [{ name: "Town", country: "PT", lat: 10, lng: 20 }],
    whereabouts: [[0, 0, true]],
    zones: [[0, 0]],
    bases: [[0, ...home]],
  };
}

const compare = (a: Replay, b: Replay) => {
  const [x, y] = align([a, b])!.map((m) => m.replay);
  return findTogether([new Track(x), new Track(y)], 0, x.end);
};

describe("finding time together", () => {
  it("counts the overlap of two visits to one place", () => {
    const t = compare(person(HOME_A, [[30, 34, CAFE]]), person(HOME_B, [[32, 36, north(CAFE, 0.1)]]));
    expect(t.meetings).toHaveLength(1);
    expect(t.hours).toBeCloseTo(2, 0);
    expect(t.days).toBe(1);
    expect(t.moments[0].cities[0].name).toBe("Town");
    expect(t.pairs[0].everyday).toBeNull();
  });

  it("isn't fooled by the same place at different times", () => {
    const t = compare(person(HOME_A, [[30, 32, CAFE]]), person(HOME_B, [[33, 35, CAFE]]));
    expect(t.meetings).toHaveLength(0);
    expect(t.hours).toBe(0);
  });

  it("ignores passing by for a few minutes", () => {
    const t = compare(person(HOME_A, [[30, 32, CAFE]]), person(HOME_B, [[31.85, 34, CAFE]]));
    expect(t.meetings).toHaveLength(0);
  });

  it("makes one trip of several days away, and none of its nights apart", () => {
    const trip = (offset: number): [number, number, Spot][] => [
      [100, 110, BEACH],
      [111, 121, north(BEACH, 3 + offset)],
      [122, 134, BEACH],
    ];
    const t = compare(person(HOME_A, trip(0)), person(HOME_B, trip(4)));
    expect(t.meetings.length).toBeGreaterThan(1);
    expect(t.moments).toHaveLength(1);
    expect(t.moments[0]).toMatchObject({ away: true, days: 2 });
    expect(t.hours).toBeLessThan(26);
  });

  it("keeps an office they share out of the list of occasions", () => {
    const work = Array.from({ length: 10 }, (_, d): [number, number, Spot] => [d * 24 + 9, d * 24 + 17, CAFE]);
    const t = compare(person(HOME_A, [...work, [300, 303, north(CAFE, 5)]]), person(HOME_B, [...work, [300, 303, north(CAFE, 5)]]));
    expect(t.pairs[0].everyday).toEqual({ days: 10, places: 1 });
    expect(t.moments).toHaveLength(1);
    expect(t.moments[0].from).toBeCloseTo(300 * HOUR, -3);
  });

  it("notices a near miss, but not neighbours", () => {
    const miss = compare(person(HOME_A, [[30, 33, BEACH]]), person(HOME_B, [[30, 33, north(BEACH, 0.6)]]));
    expect(miss.meetings).toHaveLength(0);
    expect(miss.nearMisses).toHaveLength(1);
    expect(miss.nearMisses[0].km).toBeCloseTo(0.6, 1);

    const visits = (d: number) => Array.from({ length: 12 }, (_, i): [number, number, Spot] => [i * 24 + 9, i * 24 + 12, north(CAFE, d + i * 20)]);
    const next = compare(person(HOME_A, visits(0)), person(north(HOME_A, 0.6), visits(9)));
    expect(next.nearMisses).toHaveLength(0);
    expect(next.closest!.km).toBeCloseTo(0.6, 1);
  });

  it("puts two phones on the same flight together, whenever they lost signal", () => {
    const fly = (home: Spot, off: number, on: number, to: Spot): Replay => ({
      ...person(home, []),
      stays: [],
      points: [[0, ...CAFE, STILL], [off * HOUR, ...CAFE, STILL], [on * HOUR, ...to, FLIGHT], [480 * HOUR, ...to, STILL]],
    });
    const far: Spot = [40, 60];
    const t = compare(fly(HOME_A, 50, 56, far), fly(HOME_B, 50.4, 56.3, far));
    expect(t.km).toBeGreaterThan(4000);
    const other = compare(fly(HOME_A, 50, 56, far), fly(HOME_B, 50.4, 56.3, [42, 90]));
    expect(other.km).toBeLessThan(1);
  });

  it("doesn't guess where a silent phone was", () => {
    const silent: Replay = {
      ...person(HOME_A, []),
      stays: [],
      points: [[0, ...HOME_A, STILL], [HOUR, ...HOME_A, STILL], [10 * HOUR, ...BEACH, CAR], [480 * HOUR, ...BEACH, STILL]],
    };
    expect(new Track(silent).at(5 * HOUR)).toBeNull();
    expect(new Track(silent).at(HOUR / 2)).toMatchObject({ kmh: 0 });
  });
});

describe("more than two people", () => {
  const all = (...people: Replay[]) => {
    const members = align(people)!;
    return findTogether(members.map((m) => new Track(m.replay)), 0, members[0].replay.end);
  };
  const HOME_C: Spot = [10.4, 20.4];

  it("makes one occasion of one evening, and counts its hours once", () => {
    const t = all(person(HOME_A, [[30, 34, CAFE]]), person(HOME_B, [[30, 34, CAFE]]), person(HOME_C, [[30.5, 34, CAFE]]));
    expect(t.moments).toHaveLength(1);
    expect(t.moments[0].people).toEqual([0, 1, 2]);
    expect(t.hours).toBeCloseTo(4, 0);
    expect(t.pairs).toHaveLength(3);
    expect(t.pairs[0].people).toEqual([0, 1]);
  });

  it("doesn't say someone was there all week when they came to dinner", () => {
    const t = all(person(HOME_A, [[100, 200, BEACH]]), person(HOME_B, [[100, 200, BEACH]]), person(HOME_C, [[150, 153, BEACH]]));
    expect(t.moments.map((m) => m.people)).toEqual([[0, 1], [0, 1, 2]]);
    expect(t.hours).toBeCloseTo(100, 0);
  });

  it("keeps two separate evenings separate", () => {
    const D = person([10.6, 20.6], [[30, 34, BEACH]]);
    const t = all(person(HOME_A, [[30, 34, CAFE]]), person(HOME_B, [[30, 34, CAFE]]), person(HOME_C, [[30, 34, BEACH]]), D);
    expect(t.moments.map((m) => m.people)).toEqual(expect.arrayContaining([[0, 1], [2, 3]]));
    expect(t.moments).toHaveLength(2);
  });

  it("covers dates that only some of them share", () => {
    const late = { ...person(HOME_C, [[30, 34, CAFE]]), start: EPOCH + 10 * DAY };
    const members = align([person(HOME_A, [[270, 274, CAFE]]), person(HOME_B, [], 5), late])!;
    expect(members[0].replay.end).toBe(20 * DAY);
    expect(members[1].to).toBe(5 * DAY);
    expect(members[2].from).toBe(10 * DAY);
    const t = findTogether(members.map((m) => new Track(m.replay)), 0, 20 * DAY);
    expect(t.pairs.map((p) => p.people)).toEqual([[0, 2]]);
  });
});

describe("lining replays up", () => {
  it("counts both from the first day they share", () => {
    const a = person(HOME_A, [[130, 134, CAFE]]);
    const early = { ...person(HOME_B, [[130 + 48, 134 + 48, CAFE]]), start: EPOCH - 2 * DAY };
    const [x, y] = align([a, early])!.map((m) => m.replay);
    expect(x.start).toBe(y.start);
    expect(x.end).toBe(18 * DAY);
    expect(compare(a, early).hours).toBeCloseTo(4, 0);
    expect(compare(early, a).hours).toBeCloseTo(4, 0);
  });

  it("gives up when they share no dates", () => {
    expect(align([person(HOME_A, []), { ...person(HOME_B, []), start: EPOCH + 40 * DAY }])).toBeNull();
  });
});

describe("the sample pair", () => {
  const load = (name: string): Replay => JSON.parse(readFileSync(new URL(`../../public/${name}.json`, import.meta.url), "utf8"));
  const members = align([load("sample"), load("sample-friend")])!;
  const { end } = members[0].replay;
  const tracks = members.map((m) => new Track(m.replay));
  const { models, together, featured, shots } = planGroup(tracks, 0, end);
  const [a, b] = models;
  const wide: Viewport = { width: 1280, height: 720, padding: { top: 50, right: 60, bottom: 130, left: 370 } };
  const tall: Viewport = { width: 400, height: 720, padding: { top: 190, right: 20, bottom: 235, left: 20 } };

  it("finds the two trips and the near miss they were written with", () => {
    expect(together.moments.map((m) => [m.cities[0].name, m.away])).toEqual([["Porto", true], ["Lagos", true]]);
    expect(together.nearMisses.map((m) => m.city!.name)).toEqual(["London"]);
    expect(together.nearMisses[0].km).toBeLessThan(0.6);
  });

  it("finds the same whoever is added first", () => {
    const swapped = findTogether([tracks[1], tracks[0]], 0, end);
    expect(swapped.hours).toBeCloseTo(together.hours, 5);
    expect(swapped.moments).toHaveLength(together.moments.length);
  });

  it("runs both people on one clock and slows down for time together", () => {
    expect(b.clock).toBe(a.clock);
    for (const m of [...featured, ...together.nearMisses]) expect(a.clock.toPlay(m.to) - a.clock.toPlay(m.from)).toBeGreaterThan(1.99);
    for (let s = 0; s < a.clock.duration; s += 0.5) expect(a.clock.toPlay(a.clock.toReal(s))).toBeCloseTo(s, 5);
    expect(a.clock.duration).toBeLessThan(120);
  });

  it("adds up as it plays", () => {
    expect(soFar(together.shared, 0)).toEqual({ hours: 0, km: 0 });
    expect(soFar(together.shared, end).hours).toBeCloseTo(together.hours, 6);
    expect(soFar(together.shared, end).km).toBeCloseTo(together.km, 6);
  });

  it("covers the whole time with shots", () => {
    expect(shots[0].start).toBe(0);
    for (let i = 1; i < shots.length; i++) expect(shots[i].start).toBeCloseTo(shots[i - 1].end, 9);
    expect(shots.at(-1)!.end).toBeCloseTo(a.clock.duration + CLOSING_SECONDS, 9);
  });

  it.each([["wide", wide], ["tall", tall]])("moves smoothly and keeps both people on screen (%s)", (_, viewport) => {
    const camera = new Camera(shots);
    camera.layout(viewport);
    let previous = camera.viewAt(0);
    let outside = 0;
    let frames = 0;
    for (let s = 0; s < a.clock.duration; s += 1 / 60) {
      const view = camera.viewAt(s);
      expect(Math.abs(view.zoom - previous.zoom)).toBeLessThan(0.6);
      previous = view;
      const world = 512 * 2 ** view.zoom;
      for (const model of models) {
        const head = model.headAt(s);
        const dx = Math.abs(nearestCopy(head.x, view.x) - view.x) * world;
        const dy = Math.abs(head.y - view.y) * world;
        frames++;
        if (dx > viewport.width / 2 || dy > viewport.height / 2) outside++;
      }
    }
    expect(outside / frames).toBeLessThan(0.02);
  });

  it("reports the occasion on screen, then the end", () => {
    let frame!: GroupFrame;
    const player = new GroupPlayer({
      container: { clientWidth: 1280, clientHeight: 720 } as HTMLElement,
      members,
      interactive: false,
      padding: () => wide.padding,
      onFrame: (f) => (frame = f),
      onError: () => {},
    });
    const [porto] = player.together.moments;
    player.show((porto.from + porto.to) / 2);
    expect(frame).toMatchObject({ moment: porto, playing: false, ended: false });
    const [london] = player.together.nearMisses;
    player.show((london.from + london.to) / 2);
    expect(frame).toMatchObject({ moment: null, miss: london });
    player.show(porto.from - 20 * DAY);
    expect(frame.moment).toBeNull();
    expect(frame.apart).toBeGreaterThan(200);
    player.seek(player.duration);
    expect(frame.ended).toBe(true);
    player.setRange(0, 30 * DAY);
    expect(player.together.meetings).toHaveLength(0);
  });
});
