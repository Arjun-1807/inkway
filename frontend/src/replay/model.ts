import { soloClock, type Clock } from "./clock";
import { flightArc, kmBetween, lastAtOrBefore, project, type Point } from "./geo";
import { FLIGHT, MODES, STILL } from "./modes";
import type { City, Replay } from "./types";

const DAY = 86400;
/** Further than this from where you live counts as being away. */
export const AWAY_KM = 150;
const SIGN_SECONDS = 0.6;
/** Less time than this in a country is changing planes, not visiting. */
const VISIT_HOURS = 6;

export interface Flight {
  /** Index of the point it leaves from. It lands at `from + 1`. */
  from: number;
  arc: Point[];
}

export interface Stats {
  km: number;
  trips: number;
  places: number;
  days: number;
  byMode: Float64Array;
  tripsByMode: Float64Array;
}

/** Distance and trips for one way of travelling, or for all of them. */
export const totalsFor = (stats: Stats, only: number | null) =>
  only === null
    ? { km: stats.km, trips: stats.trips }
    : { km: stats.byMode[only], trips: stats.tripsByMode[only] };

export interface VisitedPlace {
  x: number;
  y: number;
  /** Playback second it was first visited. */
  at: number;
  hours: number;
}

export interface Whereabouts {
  city: City | null;
  inside: boolean;
}

/** Everything needed to play one stretch of a replay, indexed for fast lookup by time. */
export class Model {
  readonly from: number;
  readonly to: number;
  readonly clock: Clock;
  readonly count: number;
  readonly lat: Float64Array;
  readonly lng: Float64Array;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly mode: Int8Array;
  /** When each point was reached, in seconds since the replay's start. */
  readonly times: Float64Array;
  /** Playback second of each point. */
  readonly at: Float64Array;
  /** Whether each point is far from where the person was living at the time. */
  readonly away: Uint8Array;
  /** Index into `replay.bases` for each point. */
  readonly base: Uint16Array;
  readonly flights: Flight[] = [];
  readonly places: VisitedPlace[];
  readonly cities: City[];
  readonly countries: string[];

  private readonly signs = new Map<number, Whereabouts>();
  private readonly tripEnds: number[] = [];
  private readonly tripTotals: Pick<Stats, "km" | "byMode" | "tripsByMode">[] = [];
  private readonly placeTimes: number[];
  private readonly zoneTimes: number[];
  private readonly whereTimes: number[];

  constructor(
    readonly replay: Replay,
    from = 0,
    to = replay.end,
    /** Two people on one map share a clock. Left out, the pace suits this person alone. */
    clock?: Clock,
  ) {
    this.from = Math.max(0, from);
    this.to = Math.min(replay.end, to);
    this.zoneTimes = replay.zones.map((z) => z[0]);
    this.whereTimes = replay.whereabouts.map((w) => w[0]);

    const points = this.slice(replay.points);
    const n = (this.count = points.length);
    this.times = new Float64Array(n);
    this.lat = new Float64Array(n);
    this.lng = new Float64Array(n);
    this.x = new Float64Array(n);
    this.y = new Float64Array(n);
    this.at = new Float64Array(n);
    this.mode = new Int8Array(n);
    this.away = new Uint8Array(n);
    this.base = new Uint16Array(n);

    const baseTimes = replay.bases.map((b) => b[0]);
    const awayDays = new Set<number>();
    const activeDays = new Set<number>();
    points.forEach(([time, lat, lng, mode], i) => {
      const p = project(lat, lng);
      this.times[i] = time;
      this.lat[i] = lat;
      this.lng[i] = lng;
      this.x[i] = p.x;
      this.y[i] = p.y;
      this.mode[i] = mode;
      this.base[i] = Math.max(0, lastAtOrBefore(baseTimes, time));
      const [, baseLat, baseLng] = replay.bases[this.base[i]];
      this.away[i] = kmBetween(lat, lng, baseLat, baseLng) > AWAY_KM ? 1 : 0;
      const day = this.dayOf(time);
      activeDays.add(day);
      if (this.away[i]) awayDays.add(day);
      if (mode === FLIGHT && i > 0) {
        this.flights.push({ from: i - 1, arc: flightArc(this.lat[i - 1], this.lng[i - 1], lat, lng) });
      }
    });

    const stays = replay.stays.filter(([start, end]) => end >= this.from && start <= this.to);
    for (const [start, end] of stays) {
      for (let day = this.dayOf(start); day <= this.dayOf(end); day++) activeDays.add(day);
    }

    // Time away plays slower, but less so for someone who is away most of the time.
    const totalDays = this.dayOf(this.to) - this.dayOf(this.from) + 1;
    const awayWeight = 1 + 3 * Math.min(1, (0.25 * totalDays) / Math.max(1, awayDays.size));
    this.clock = clock ?? soloClock({
      start: this.from,
      end: this.to,
      flights: this.flights.map((f) => ({ start: this.times[f.from], end: this.times[f.from + 1] })),
      weight: (time) => {
        const day = this.dayOf(time);
        if (awayDays.has(day)) return awayWeight;
        return activeDays.has(day) ? 1 : 0.1;
      },
    });
    for (let i = 0; i < n; i++) this.at[i] = this.clock.toPlay(this.times[i]);

    this.places = this.visitedPlaces(stays);
    this.placeTimes = this.places.map((p) => p.at);
    if (stays.length) {
      const cityIds = new Set(stays.map(([, , place]) => replay.places[place][2]).filter((c) => c >= 0));
      this.cities = [...cityIds].map((c) => replay.cities[c]);
      this.countries = this.visitedCountries(stays);
    } else {
      // An export with routes but no visits: count wherever the routes went.
      const passed = replay.whereabouts.filter(([t, city]) => city >= 0 && t >= this.from && t <= this.to);
      this.cities = [...new Set(passed.filter(([, , inside]) => inside).map(([, city]) => replay.cities[city]))];
      this.countries = [...new Set(passed.map(([, city]) => replay.cities[city].country))];
    }

    let km = 0;
    const byMode = new Float64Array(MODES.length);
    const tripsByMode = new Float64Array(MODES.length);
    const trips = replay.trips
      .filter(([start, end]) => start >= this.from && end <= this.to)
      .sort((a, b) => a[1] - b[1]);
    for (const [, end, mode, distance] of trips) {
      km += distance;
      byMode[mode] += distance;
      tripsByMode[mode]++;
      this.tripEnds.push(end);
      this.tripTotals.push({ km, byMode: byMode.slice(), tripsByMode: tripsByMode.slice() });
    }
  }

  /** Points in range, opening with wherever the person already was. */
  private slice(points: Replay["points"]): Replay["points"] {
    const inside = points.filter(([t]) => t >= this.from && t <= this.to);
    let before: Replay["points"][number] | undefined;
    for (const p of points) {
      if (p[0] >= this.from) break;
      before = p;
    }
    const opening = before ?? inside[0] ?? points[0];
    const rest = before ? inside : inside.slice(1);
    // Part of a flight at the start of the range has no beginning to draw it from.
    const first = rest[0];
    if (before && first?.[3] === FLIGHT) return [[first[0], first[1], first[2], STILL], ...rest.slice(1)];
    return [[Math.max(this.from, opening[0]), opening[1], opening[2], STILL], ...rest];
  }

  private visitedPlaces(stays: Replay["stays"]): VisitedPlace[] {
    const found = new Map<number, VisitedPlace>();
    for (const [start, end, id] of stays) {
      const hours = (Math.min(end, this.to) - Math.max(start, this.from)) / 3600;
      const seen = found.get(id);
      if (seen) seen.hours += hours;
      else {
        const [lat, lng] = this.replay.places[id];
        const at = this.clock.toPlay(Math.max(start, this.from));
        found.set(id, { ...project(lat, lng), at, hours });
      }
    }
    return [...found.values()].sort((a, b) => a.at - b.at);
  }

  private visitedCountries(stays: Replay["stays"]): string[] {
    const hours = new Map<string, number>();
    for (const [start, end] of stays) {
      const country = this.whereAt((start + end) / 2).city?.country;
      if (country) hours.set(country, (hours.get(country) ?? 0) + (end - start) / 3600);
    }
    return [...hours].filter(([, h]) => h >= VISIT_HOURS).map(([country]) => country);
  }

  private dayOf(time: number): number {
    return Math.floor((this.replay.start + time + this.offsetAt(time)) / DAY);
  }

  /** Seconds east of UTC where the person was. */
  private offsetAt(time: number): number {
    const i = Math.max(0, lastAtOrBefore(this.zoneTimes, time));
    return (this.replay.zones[i]?.[1] ?? 0) * 60;
  }

  /** The traveller's own wall clock. Read it with the getUTC* methods. */
  localDate(time: number): Date {
    return new Date((this.replay.start + time + this.offsetAt(time)) * 1000);
  }

  /**
   * The place to show on the sign. Days go by in a blink, so this is wherever most of the
   * surrounding moment was spent, and changes at most every SIGN_SECONDS.
   */
  signAt(seconds: number): Whereabouts {
    const slot = Math.floor(Math.min(seconds, this.clock.duration - 1e-6) / SIGN_SECONDS);
    let sign = this.signs.get(slot);
    if (!sign) {
      const seen = new Map<string, { where: Whereabouts; n: number }>();
      for (let k = 0; k < 24; k++) {
        const moment = (slot + (k + 0.5) / 24) * SIGN_SECONDS;
        // In the air you're nowhere yet, so a flight mustn't outvote the place it lands.
        if (this.destinationAt(moment)) continue;
        const where = this.whereAt(this.clock.toReal(moment));
        const key = `${where.city?.name}/${where.city?.country}/${where.inside}`;
        const entry = seen.get(key) ?? { where, n: 0 };
        // A named city beats the countryside around it.
        entry.n += where.inside ? 2 : 1;
        seen.set(key, entry);
      }
      const best = [...seen.values()].sort((a, b) => b.n - a.n)[0];
      sign = best?.where ?? this.whereAt(this.clock.toReal(seconds));
      this.signs.set(slot, sign);
    }
    return sign;
  }

  /** Where the flight in progress lands, or null when on the ground. */
  destinationAt(seconds: number): Whereabouts | null {
    const flight = this.flights.find((f) => this.at[f.from] <= seconds && seconds < this.at[f.from + 1]);
    return flight ? this.whereAt(this.times[flight.from + 1]) : null;
  }

  whereAt(time: number): Whereabouts {
    const row = this.replay.whereabouts[Math.max(0, lastAtOrBefore(this.whereTimes, time))];
    if (!row || row[1] < 0) return { city: null, inside: false };
    return { city: this.replay.cities[row[1]], inside: row[2] };
  }

  statsAt(seconds: number): Stats {
    const time = this.clock.toReal(seconds);
    const i = lastAtOrBefore(this.tripEnds, time);
    const none = new Float64Array(MODES.length);
    const totals = this.tripTotals[i] ?? { km: 0, byMode: none, tripsByMode: none };
    return {
      ...totals,
      trips: i + 1,
      places: lastAtOrBefore(this.placeTimes, seconds) + 1,
      days: this.dayOf(time) - this.dayOf(this.from) + 1,
    };
  }

  /** Where the traveller is at a playback second, and how they're moving. */
  headAt(seconds: number): Point & { mode: number } {
    const i = Math.max(0, Math.min(this.count - 1, lastAtOrBefore(this.at, seconds)));
    const next = i + 1;
    // Before the first point there's nothing to come from, so wait there.
    if (seconds < this.at[0] || next >= this.count || this.mode[next] === STILL) {
      return { x: this.x[i], y: this.y[i], mode: STILL };
    }
    const f = (seconds - this.at[i]) / Math.max(1e-9, this.at[next] - this.at[i]);
    const mode = this.mode[next];
    if (mode === FLIGHT) {
      const arc = this.flights[lastAtOrBefore(this.flights.map((x) => x.from), i)].arc;
      const k = Math.min(arc.length - 2, Math.floor(f * (arc.length - 1)));
      const g = f * (arc.length - 1) - k;
      return {
        x: arc[k].x + (arc[k + 1].x - arc[k].x) * g,
        y: arc[k].y + (arc[k + 1].y - arc[k].y) * g,
        mode,
      };
    }
    return {
      x: this.x[i] + (this.x[next] - this.x[i]) * f,
      y: this.y[i] + (this.y[next] - this.y[i]) * f,
      mode,
    };
  }
}
