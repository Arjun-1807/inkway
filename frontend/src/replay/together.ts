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

/** One unbroken stretch in the same place, or on the same journey, at the same time. */
export interface Meeting {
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

export interface Together {
  meetings: Meeting[];
  /** Occasions, in date order. Places shared all the time are left to `everyday`. */
  moments: Moment[];
  everyday: { days: number; places: number } | null;
  nearMisses: NearMiss[];
  /** The closest they came, for two people who never met. */
  closest: NearMiss | null;
  hours: number;
  km: number;
  days: number;
}

/**
 * Find when two people were in the same place at the same time. Both replays must count time
 * from the same start (see `align`). Phones can be a street out, so this says "same place, same
 * time", not that they met.
 */
export function findTogether(a: Track, b: Track, from: number, to: number): Together {
  const same: number[] = [];
  const near: { time: number; km: number }[] = [];
  let closest: { time: number; km: number } | null = null;

  for (let time = from; time <= to; time += STEP) {
    const p = a.at(time);
    const q = b.at(time);
    if (!p || !q) continue;
    if (p.flight >= 0 || q.flight >= 0) {
      if (sameFlight(a, b, p.flight, q.flight)) same.push(time);
      continue;
    }
    const km = kmBetween(p.lat, p.lng, q.lat, q.lng);
    const slack = Math.min(MAX_SLACK_KM, Math.min(p.kmh, q.kmh) * SLACK_HOURS);
    if (km <= Math.max(SAME_SPOT_KM, slack)) same.push(time);
    else if (km <= NEAR_KM) near.push({ time, km });
    if (!closest || km < closest.km) closest = { time, km };
  }

  const meetings = joinUp(same, BRIDGE, to)
    .map(([start, end]) => describe(a, b, start, end))
    .filter((m) => m.to - m.from >= (m.riding ? MIN_RIDE : MIN_MEETING));
  const everydayPlaces = markEveryday(a, meetings);
  const everyday = meetings.filter((m) => m.everyday);

  return {
    meetings,
    moments: groupMoments(a, meetings.filter((m) => !m.everyday)),
    everyday: everyday.length ? { days: daysOf(a, everyday).size, places: everydayPlaces } : null,
    nearMisses: findNearMisses(a, b, near, meetings),
    closest: closest && spot(a, closest, closest.time, closest.time),
    hours: meetings.reduce((sum, m) => sum + (m.to - m.from) / HOUR, 0),
    km: meetings.reduce((sum, m) => sum + m.km, 0),
    days: daysOf(a, meetings).size,
  };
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

function describe(a: Track, b: Track, from: number, to: number): Meeting {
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

const daysOf = (track: Track, meetings: Meeting[]): Set<number> => {
  const days = new Set<number>();
  for (const { from, to } of meetings) {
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
  return groups.map((group) => {
    const cities = new Map<City, number>();
    for (const m of group) if (m.city) cities.set(m.city, (cities.get(m.city) ?? 0) + (m.riding ? 0.01 : 1) * (m.to - m.from));
    return {
      from: group[0].from,
      to: group[group.length - 1].to,
      meetings: group,
      hours: group.reduce((sum, m) => sum + (m.to - m.from) / HOUR, 0),
      km: group.reduce((sum, m) => sum + m.km, 0),
      days: daysOf(track, group).size,
      cities: [...cities].sort((x, y) => y[1] - x[1]).map(([city]) => city),
      away: group.some((m) => m.away),
    };
  });
}

function spot(track: Track, { time, km }: { time: number; km: number }, from: number, to: number): NearMiss {
  const { lat, lng } = track.at(time)!;
  return { time, from, to, km, lat, lng, city: track.cityAt(time) };
}

function findNearMisses(a: Track, b: Track, near: { time: number; km: number }[], meetings: Meeting[]): NearMiss[] {
  const stretches = joinUp(near.map((n) => n.time), STEP, Infinity).filter(([from, to]) => to - from >= MIN_NEAR);
  const apart = stretches.filter(([from, to]) => meetings.every((m) => m.from - to > NEAR_MARGIN || from - m.to > NEAR_MARGIN));
  let next = 0;
  const found = apart.map(([from, to]) => {
    while (near[next].time < from) next++;
    let best = near[next];
    for (; next < near.length && near[next].time < to; next++) if (near[next].km < best.km) best = near[next];
    return spot(a, best, from, to);
  });
  // Neighbours pass within a kilometre every day. That's no surprise.
  const surprising = found.filter((miss) => {
    const days = new Set(found.filter((o) => kmBetween(o.lat, o.lng, miss.lat, miss.lng) <= NEAR_KM).map((o) => a.dayOf(o.time)));
    return days.size < NEAR_HABIT_DAYS;
  });
  const isAway = (m: NearMiss) => (a.isAway(m.time, m.lat, m.lng) || b.isAway(m.time, m.lat, m.lng) ? 1 : 0);
  const seen = new Set<number>();
  return surprising
    .sort((x, y) => isAway(y) - isAway(x) || x.km - y.km)
    .filter((m) => !seen.has(a.dayOf(m.time)) && seen.add(a.dayOf(m.time)))
    .slice(0, MAX_NEAR)
    .sort((x, y) => x.time - y.time);
}

/**
 * Cut two replays to the dates they share, both counting from the same start.
 * Null if they share less than a day.
 */
export function align(a: Replay, b: Replay): [Replay, Replay] | null {
  const start = Math.max(a.start, b.start);
  const end = Math.min(a.start + a.end, b.start + b.end) - start;
  if (end < DAY) return null;
  return [shift(a, start, end), shift(b, start, end)];
}

/** Times before the new start go negative. They still say where someone already was. */
function shift(replay: Replay, start: number, end: number): Replay {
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
