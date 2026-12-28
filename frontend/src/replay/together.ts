import { kmBetween, lastAtOrBefore } from "./geo";
import { AWAY_KM } from "./model";
import { FLIGHT, STILL } from "./modes";
import type { City, Replay } from "./types";

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86400;

/** How often to compare where two people were. */
const STEP = 5 * MINUTE;
/** Visits within 150 m are one place, and phones are off by a little more. */
const SAME_SPOT_KM = 0.2;
/** Two phones on one bus log it at slightly different times, so moving gets a minute's slack. */
const SLACK_HOURS = 1 / 60;
const MAX_SLACK_KM = 1.5;
/** Nothing logged for this long while moving: we can't say where they were. */
const MAX_SILENCE = 45 * MINUTE;
/** Losing sight of each other for less than this doesn't end a meeting. */
const BRIDGE = 45 * MINUTE;
const MIN_MEETING = 20 * MINUTE;
const MIN_RIDE = 10 * MINUTE;
const SAME_AIRPORT_KM = 50;
/** Somewhere shared on at least this many days is part of daily life, not an occasion. */
const EVERYDAY_DAYS = 8;
const SAME_PLACE_KM = 0.3;

const NEAR_KM = 1;
const MIN_NEAR = 15 * MINUTE;
/** Too close to a real meeting to be a surprise. */
const NEAR_MARGIN = 12 * HOUR;
/** Passing this often means living nearby. */
const NEAR_HABIT_DAYS = 3;
const MAX_NEAR = 3;

interface Fix {
  lat: number;
  lng: number;
  /** 0 when staying put. */
  kmh: number;
  /** Index of the point this flight lands at, or -1. */
  flight: number;
}

/** Where someone was at any moment, or null when their phone doesn't say. */
export class Track {
  private readonly times: number[];
  private readonly stayStarts: number[];
  private readonly whereTimes: number[];
  private readonly baseTimes: number[];
  /** Distance travelled by each point. */
  private readonly travelled: number[] = [0];

  constructor(readonly replay: Replay) {
    const { points } = replay;
    this.times = points.map((p) => p[0]);
    this.stayStarts = replay.stays.map((s) => s[0]);
    this.whereTimes = replay.whereabouts.map((w) => w[0]);
    this.baseTimes = replay.bases.map((b) => b[0]);
    for (let i = 1; i < points.length; i++) {
      const [, lat, lng, mode] = points[i];
      const km = mode === STILL ? 0 : kmBetween(points[i - 1][1], points[i - 1][2], lat, lng);
      this.travelled.push(this.travelled[i - 1] + km);
    }
  }

  at(time: number): Fix | null {
    const { stays, places, points } = this.replay;
    // A stay is surer than the path. Short ones can sit inside long ones, so look back a little.
    const last = lastAtOrBefore(this.stayStarts, time);
    for (let i = last; i >= 0 && i > last - 4; i--) {
      if (stays[i][1] < time) continue;
      const [lat, lng] = places[stays[i][2]];
      return { lat, lng, kmh: 0, flight: -1 };
    }
    const i = lastAtOrBefore(this.times, time);
    if (i < 0 || i + 1 >= points.length) return null;
    const [start, lat, lng] = points[i];
    const [end, lat2, lng2, mode] = points[i + 1];
    const km = kmBetween(lat, lng, lat2, lng2);
    if (km < SAME_SPOT_KM) return { lat, lng, kmh: 0, flight: -1 };
    if (mode !== FLIGHT && end - start > MAX_SILENCE) return null;
    if (mode === STILL) return { lat, lng, kmh: 0, flight: -1 };
    const f = (time - start) / Math.max(1, end - start);
    const east = ((lng2 - lng + 540) % 360) - 180;
    return {
      lat: lat + (lat2 - lat) * f,
      lng: lng + east * f,
      kmh: (km / Math.max(1, end - start)) * HOUR,
      flight: mode === FLIGHT ? i + 1 : -1,
    };
  }

  kmBy(time: number): number {
    const i = Math.max(0, lastAtOrBefore(this.times, time));
    if (i + 1 >= this.times.length) return this.travelled[i];
    const f = Math.max(0, time - this.times[i]) / Math.max(1, this.times[i + 1] - this.times[i]);
    return this.travelled[i] + (this.travelled[i + 1] - this.travelled[i]) * f;
  }

  cityAt(time: number): City | null {
    const row = this.replay.whereabouts[Math.max(0, lastAtOrBefore(this.whereTimes, time))];
    return row && row[1] >= 0 ? this.replay.cities[row[1]] : null;
  }

  /** Whether a spot is far from where this person was living at the time. */
  isAway(time: number, lat: number, lng: number): boolean {
    const base = this.replay.bases[Math.max(0, lastAtOrBefore(this.baseTimes, time))];
    return base !== undefined && kmBetween(lat, lng, base[1], base[2]) > AWAY_KM;
  }

  /** Day number on their own calendar. */
  dayOf(time: number): number {
    const { zones, start } = this.replay;
    let offset = zones[0]?.[1] ?? 0;
    for (const [from, minutes] of zones) {
      if (from > time) break;
      offset = minutes;
    }
    return Math.floor((start + time + offset * MINUTE) / DAY);
  }
}

/** Two people, by their place in the list. */
export type Two = [number, number];

/** One unbroken stretch that two people spent in the same place, or on the same journey. */
export interface Meeting {
  people: Two;
  from: number;
  to: number;
  /** Distance covered together. */
  km: number;
  lat: number;
  lng: number;
  city: City | null;
  /** Mostly on the move. */
  riding: boolean;
  /** Far from where at least one of them lives. */
  away: boolean;
  everyday: boolean;
}

/** Meetings that belong together, such as a weekend away. */
export interface Moment {
  /** Everyone who was there, in order. */
  people: number[];
  from: number;
  to: number;
  meetings: Meeting[];
  hours: number;
  km: number;
  /** How many calendar days it touched. */
  days: number;
  /** Most time first. */
  cities: City[];
  away: boolean;
}

/** Close, but never in the same place that day. */
export interface NearMiss {
  people: Two;
  /** When they were closest. */
  time: number;
  /** How long they stayed close. */
  from: number;
  to: number;
  km: number;
  lat: number;
  lng: number;
  city: City | null;
}

/** How much two people shared. */
export interface PairTotal {
  people: Two;
  hours: number;
  km: number;
  days: number;
  /** How much of it was at places they share all the time. */
  everyday: { days: number; places: number } | null;
}

/** A stretch when at least two people were together, whoever they were. */
export interface Shared {
  from: number;
  to: number;
  km: number;
}

export interface Together {
  /** Between every two people, in date order. */
  meetings: Meeting[];
  /** Occasions, in date order. Places shared all the time are left to `everyday`. */
  moments: Moment[];
  shared: Shared[];
  /** Most time first. Pairs who never met are left out. */
  pairs: PairTotal[];
  nearMisses: NearMiss[];
  /** The closest any two came, for people who never met. */
  closest: NearMiss | null;
  hours: number;
  km: number;
  days: number;
}

/**
 * Find when people were in the same place at the same time. All replays must count time from the
 * same start (see `align`). Phones can be a street out, so this says "same place, same time", not
 * that they met.
 */
export function findTogether(tracks: Track[], from: number, to: number): Together {
  const times: number[] = [];
  for (let time = from; time <= to; time += STEP) times.push(time);
  const fixes = tracks.map((track) => times.map((time) => track.at(time)));

  const found = tracks.flatMap((_, i) =>
    tracks.slice(i + 1).map((_, k) => comparePair(tracks, fixes, times, [i, i + 1 + k], to)),
  );
  const meetings = found.flatMap((f) => f.meetings).sort((a, b) => a.from - b.from);
  const shared = shareOut(meetings);
  return {
    meetings,
    moments: mergeMoments(tracks[0], found.flatMap((f) => f.moments)),
    shared,
    pairs: found
      .filter((f) => f.meetings.length)
      .map((f) => f.total)
      .sort((a, b) => b.hours - a.hours),
    nearMisses: pickNearMisses(tracks, found.flatMap((f) => f.nearMisses)),
    closest: found.reduce<NearMiss | null>((best, { closest: c }) => (c && (!best || c.km < best.km) ? c : best), null),
    hours: shared.reduce((sum, s) => sum + (s.to - s.from) / HOUR, 0),
    km: shared.reduce((sum, s) => sum + s.km, 0),
    days: daysOf(tracks[0], shared).size,
  };
}

function comparePair(tracks: Track[], fixes: (Fix | null)[][], times: number[], people: Two, to: number) {
  const [a, b] = people.map((i) => tracks[i]);
  const [ps, qs] = people.map((i) => fixes[i]);
  const same: number[] = [];
  const near: { time: number; km: number }[] = [];
  let closest: { time: number; km: number } | null = null;

  for (const [i, time] of times.entries()) {
    const p = ps[i];
    const q = qs[i];
    if (!p || !q) continue;
    if (p.flight >= 0 || q.flight >= 0) {
      if (sameFlight(a, b, p.flight, q.flight)) same.push(time);
      continue;
    }
    // Too far north or south to matter, whatever the longitude.
    if (closest && Math.abs(p.lat - q.lat) * 110 > Math.max(closest.km, MAX_SLACK_KM)) continue;
    const km = kmBetween(p.lat, p.lng, q.lat, q.lng);
    const slack = Math.min(MAX_SLACK_KM, Math.min(p.kmh, q.kmh) * SLACK_HOURS);
    if (km <= Math.max(SAME_SPOT_KM, slack)) same.push(time);
    else if (km <= NEAR_KM) near.push({ time, km });
    if (!closest || km < closest.km) closest = { time, km };
  }

  const meetings = joinUp(same, BRIDGE, to)
    .map(([start, end]) => describe(a, b, people, start, end))
    .filter((m) => m.to - m.from >= (m.riding ? MIN_RIDE : MIN_MEETING));
  const everydayPlaces = markEveryday(a, meetings);
  const everyday = meetings.filter((m) => m.everyday);
  const total: PairTotal = {
    people,
    hours: meetings.reduce((sum, m) => sum + (m.to - m.from) / HOUR, 0),
    km: meetings.reduce((sum, m) => sum + m.km, 0),
    days: daysOf(a, meetings).size,
    everyday: everyday.length ? { days: daysOf(a, everyday).size, places: everydayPlaces } : null,
  };
  return {
    meetings,
    total,
    moments: groupMoments(a, meetings.filter((m) => !m.everyday)),
    nearMisses: findNearMisses(a, people, near, meetings),
    closest: closest && spot(a, people, closest, closest.time, closest.time),
  };
}

/** Overlapping meetings happen once, however many people were at them. */
function shareOut(meetings: Meeting[]): Shared[] {
  const groups: { from: number; to: number; km: Map<string, number> }[] = [];
  for (const m of meetings) {
    const last = groups[groups.length - 1];
    const group = last && m.from <= last.to ? last : { from: m.from, to: m.to, km: new Map<string, number>() };
    if (group !== last) groups.push(group);
    group.to = Math.max(group.to, m.to);
    const pair = m.people.join();
    group.km.set(pair, (group.km.get(pair) ?? 0) + m.km);
  }
  return groups.map(({ from, to, km }) => ({ from, to, km: Math.max(...km.values()) }));
}

/** Phones on one plane lose signal and find it again at different times, so compare the ends. */
function sameFlight(a: Track, b: Track, i: number, j: number): boolean {
  if (i < 0 || j < 0) return false;
  const [p, q] = [a.replay.points, b.replay.points];
  const close = (x: number, y: number) => kmBetween(p[x][1], p[x][2], q[y][1], q[y][2]) <= SAME_AIRPORT_KM;
  const shared = Math.min(p[i][0], q[j][0]) - Math.max(p[i - 1][0], q[j - 1][0]);
  const longest = Math.max(p[i][0] - p[i - 1][0], q[j][0] - q[j - 1][0]);
  return close(i, j) && close(i - 1, j - 1) && shared >= 0.6 * longest;
}

/** Turn moments one STEP apart into stretches, ignoring gaps up to `bridge`. */
function joinUp(times: number[], bridge: number, limit: number): [number, number][] {
  const out: [number, number][] = [];
  for (const time of times) {
    const last = out[out.length - 1];
    const end = Math.min(limit, time + STEP);
    if (last && time - last[1] <= bridge) last[1] = end;
    else out.push([time, end]);
  }
  return out;
}

function describe(a: Track, b: Track, people: Two, from: number, to: number): Meeting {
  // The spot where they spent the most time standing still.
  const spots = new Map<string, { time: number; lat: number; lng: number; n: number }>();
  let still = 0;
  let steps = 0;
  for (let time = from; time < to; time += STEP) {
    const p = a.at(time);
    if (!p) continue;
    steps++;
    if (p.kmh > 0) continue;
    still++;
    const key = `${p.lat.toFixed(3)}/${p.lng.toFixed(3)}`;
    const entry = spots.get(key) ?? { time, lat: p.lat, lng: p.lng, n: 0 };
    entry.n++;
    spots.set(key, entry);
  }
  const riding = still < steps / 2;
  let best = [...spots.values()].sort((x, y) => y.n - x.n)[0];
  if (riding || !best) {
    const time = (from + to) / 2;
    const p = a.at(time) ?? a.at(from) ?? b.at(time) ?? b.at(from);
    best = { time: to, lat: p?.lat ?? 0, lng: p?.lng ?? 0, n: 0 };
  }
  const { time, lat, lng } = best;
  return {
    people,
    from,
    to,
    km: Math.min(a.kmBy(to) - a.kmBy(from), b.kmBy(to) - b.kmBy(from)),
    lat,
    lng,
    city: a.cityAt(time) ?? b.cityAt(time),
    riding,
    away: a.isAway(time, lat, lng) || b.isAway(time, lat, lng),
    everyday: false,
  };
}

const daysOf = (track: Track, stretches: { from: number; to: number }[]): Set<number> => {
  const days = new Set<number>();
  for (const { from, to } of stretches) {
    for (let day = track.dayOf(from); day <= track.dayOf(to); day++) days.add(day);
  }
  return days;
};

/** Mark the places two people share all the time, such as a home or an office. Returns how many there are. */
function markEveryday(track: Track, meetings: Meeting[]): number {
  const places: { lat: number; lng: number; meetings: Meeting[] }[] = [];
  for (const m of meetings) {
    if (m.away) continue;
    const known = places.find((p) => kmBetween(p.lat, p.lng, m.lat, m.lng) <= SAME_PLACE_KM);
    if (known) known.meetings.push(m);
    else places.push({ lat: m.lat, lng: m.lng, meetings: [m] });
  }
  const usual = places.filter((p) => daysOf(track, p.meetings).size >= EVERYDAY_DAYS);
  for (const p of usual) for (const m of p.meetings) m.everyday = true;
  return usual.length;
}

/** A night apart doesn't end a trip, but at home it does. */
function groupMoments(track: Track, meetings: Meeting[]): Moment[] {
  const groups: Meeting[][] = [];
  for (const m of meetings) {
    const group = groups[groups.length - 1];
    const last = group?.[group.length - 1];
    if (last && m.from - last.to <= (m.away && last.away ? 16 : 3) * HOUR) group.push(m);
    else groups.push([m]);
  }
  return groups.map((group) => momentOf(track, group));
}

function momentOf(track: Track, meetings: Meeting[]): Moment {
  const cities = new Map<string, { city: City; time: number }>();
  for (const { city, riding, from, to } of meetings) {
    if (!city) continue;
    const key = `${city.name}/${city.country}`;
    const entry = cities.get(key) ?? { city, time: 0 };
    // Passing through on the way counts for next to nothing.
    entry.time += (riding ? 0.01 : 1) * (to - from);
    cities.set(key, entry);
  }
  const shared = shareOut(meetings);
  return {
    people: [...new Set(meetings.flatMap((m) => m.people))].sort((a, b) => a - b),
    from: meetings[0].from,
    to: Math.max(...meetings.map((m) => m.to)),
    meetings,
    hours: shared.reduce((sum, s) => sum + (s.to - s.from) / HOUR, 0),
    km: shared.reduce((sum, s) => sum + s.km, 0),
    days: daysOf(track, meetings).size,
    cities: [...cities.values()].sort((x, y) => y.time - x.time).map((c) => c.city),
    away: meetings.some((m) => m.away),
  };
}

/**
 * Three friends on one trip are three pairs, but one occasion. Someone who only came to dinner
 * keeps an occasion of their own, so nobody is said to have been there all week.
 */
function mergeMoments(track: Track, moments: Moment[]): Moment[] {
  const out: Moment[] = [];
  for (const m of [...moments].sort((a, b) => a.from - b.from)) {
    const i = out.findIndex((o) => {
      const overlap = Math.min(o.to, m.to) - Math.max(o.from, m.from);
      return overlap >= 0.5 * Math.max(o.to - o.from, m.to - m.from) && m.people.some((p) => o.people.includes(p));
    });
    if (i < 0) out.push(m);
    else out[i] = momentOf(track, [...out[i].meetings, ...m.meetings].sort((a, b) => a.from - b.from));
  }
  return out.sort((a, b) => a.from - b.from);
}

function spot(track: Track, people: Two, { time, km }: { time: number; km: number }, from: number, to: number): NearMiss {
  const { lat, lng } = track.at(time)!;
  return { people, time, from, to, km, lat, lng, city: track.cityAt(time) };
}

function findNearMisses(a: Track, people: Two, near: { time: number; km: number }[], meetings: Meeting[]): NearMiss[] {
  const stretches = joinUp(near.map((n) => n.time), STEP, Infinity).filter(([from, to]) => to - from >= MIN_NEAR);
  const apart = stretches.filter(([from, to]) => meetings.every((m) => m.from - to > NEAR_MARGIN || from - m.to > NEAR_MARGIN));
  let next = 0;
  const found = apart.map(([from, to]) => {
    while (near[next].time < from) next++;
    let best = near[next];
    for (; next < near.length && near[next].time < to; next++) if (near[next].km < best.km) best = near[next];
    return spot(a, people, best, from, to);
  });
  // Neighbours pass within a kilometre every day. That's no surprise.
  return found.filter((miss) => {
    const days = new Set(found.filter((o) => kmBetween(o.lat, o.lng, miss.lat, miss.lng) <= NEAR_KM).map((o) => a.dayOf(o.time)));
    return days.size < NEAR_HABIT_DAYS;
  });
}

/** The best few: far from home first, then the closest. No more than one a day. */
function pickNearMisses(tracks: Track[], found: NearMiss[]): NearMiss[] {
  const isAway = ({ people, time, lat, lng }: NearMiss) => (people.some((i) => tracks[i].isAway(time, lat, lng)) ? 1 : 0);
  const seen = new Set<number>();
  return found
    .sort((x, y) => isAway(y) - isAway(x) || x.km - y.km)
    .filter((m) => {
      const day = tracks[0].dayOf(m.time);
      return !seen.has(day) && seen.add(day);
    })
    .slice(0, MAX_NEAR)
    .sort((x, y) => x.time - y.time);
}

/** Someone on a shared map, with the stretch of it their file covers. */
export interface Member {
  replay: Replay;
  from: number;
  to: number;
}

/**
 * Set everyone's replay to count from the same start, and keep the dates at least two of them
 * share. Null if no two share as much as a day.
 */
export function align(replays: Replay[]): Member[] | null {
  const spans = replays.map((r) => [r.start, r.start + r.end]);
  const overlap = ([a, b]: number[], [c, d]: number[]) => Math.min(b, d) - Math.max(a, c) >= DAY;
  if (!spans.some((s, i) => spans.slice(i + 1).some((o) => overlap(s, o)))) return null;
  const start = spans.map((s) => s[0]).sort((a, b) => a - b)[1];
  const end = spans.map((s) => s[1]).sort((a, b) => b - a)[1];
  return replays.map((r) => ({
    replay: shift(r, start, end - start),
    from: r.start - start,
    to: r.start + r.end - start,
  }));
}

/** Times before the new start go negative. They still say where someone already was. */
export function shift(replay: Replay, start: number, end: number): Replay {
  const by = replay.start - start;
  const move = <T extends [number, ...unknown[]]>(rows: T[]) => rows.map(([t, ...rest]) => [t + by, ...rest] as T);
  const both = <T extends [number, number, ...unknown[]]>(rows: T[]) =>
    rows.map(([t, u, ...rest]) => [t + by, u + by, ...rest] as unknown as T);
  return {
    ...replay,
    start,
    end,
    points: move(replay.points),
    trips: both(replay.trips),
    stays: both(replay.stays),
    whereabouts: move(replay.whereabouts),
    zones: move(replay.zones),
    bases: move(replay.bases),
  };
}
