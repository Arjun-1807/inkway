import { absorbShort, Camera, CLOSING_SECONDS, coreBounds, groundBounds, KM, mergeSimilar, type Shot } from "./camera";
import { groupClock, type Clock, type Hold } from "./clock";
import { atLeast, emptyBounds, extend, kmBetween, lastAtOrBefore, nearestCopy, project, union, unproject, type Bounds } from "./geo";
import { Model, type Whereabouts } from "./model";
import { FLIGHT, MODES } from "./modes";
import { Playback, type PlaybackFrame, type PlaybackOptions } from "./playback";
import { findTogether, Track, type Member, type Moment, type NearMiss, type Shared, type Together } from "./together";
import { TrailLayer } from "./trails";

const HOUR = 3600;
const DAY = 86400;

/** One colour each, and gold for the time they share. */
export const PEOPLE_COLORS = ["#4db5ff", "#ff6b81", "#6fdc6f", "#b983ff", "#f2f4ff", "#1fb8a6"];
export const TOGETHER_COLOR = "#ffc53d";
/** The last colour the trails have room for. */
const TOGETHER = MODES.length - 1;
const COLORS = MODES.map((_, i) => (i === TOGETHER ? TOGETHER_COLOR : (PEOPLE_COLORS[i] ?? "#ffffff")));

/** More than this and the camera never rests. The rest are still drawn in gold. */
const MAX_FEATURED = 20;
const HOLD_BUDGET = 60;
const FLIGHT_BUDGET = 30;
const NEAR_SECONDS = 2.6;
const SHOT_SECONDS = 2;
const SIGN_SECONDS = 0.6;
/** By the end, everything but the gold is this faint. */
const FADED = 0.22;

export interface GroupFrame extends PlaybackFrame {
  /** Null while someone's file doesn't cover the date. */
  people: ({ where: Whereabouts; destination: Whereabouts | null } | null)[];
  /** Distance between the two of them, or null if there are more. */
  apart: number | null;
  /** The occasion on screen, or null. */
  moment: Moment | null;
  /** The near miss on screen, or null. */
  miss: NearMiss | null;
  /** So far. */
  hours: number;
  km: number;
}

export interface GroupOptions extends PlaybackOptions<GroupFrame> {
  /** From `align`. */
  members: Member[];
  range?: [number, number];
}

interface Plan {
  models: Model[];
  together: Together;
  /** Occasions that get their own time on screen, in date order. */
  featured: Moment[];
  shots: Shot[];
}

/** Runs several people's replays on one map, on one clock. */
export class GroupPlayer extends Playback<GroupFrame> {
  model: Model;
  together: Together;
  protected readonly trails = new TrailLayer(COLORS, TOGETHER);
  protected camera: Camera;
  private plan: Plan;
  private readonly tracks: Track[];
  private readonly members: Member[];

  constructor(options: GroupOptions) {
    super(options);
    this.members = options.members;
    this.tracks = this.members.map((m) => new Track(m.replay));
    this.plan = planGroup(this.tracks, ...(options.range ?? [0, this.members[0].replay.end]));
    this.model = this.plan.models[0];
    this.together = this.plan.together;
    this.camera = new Camera(this.plan.shots);
    this.drawRoutes();
  }

  setRange(from: number, to: number): void {
    this.plan = planGroup(this.tracks, from, to);
    this.model = this.plan.models[0];
    this.together = this.plan.together;
    this.camera = new Camera(this.plan.shots);
    this.drawRoutes();
    this.layout();
    this.seek(0);
  }

  /** Jump to a date and stop there. */
  show(time: number): void {
    if (this.playing) this.pause();
    this.seek(this.model.clock.toPlay(time));
  }

  private drawRoutes(): void {
    const { models, together } = this.plan;
    const inCompany = models.map((_, person) => {
      const spans = mergeSpans(together.meetings.filter((m) => m.people.includes(person)).map((m): Span => [m.from, m.to]));
      const starts = spans.map((s) => s[0]);
      return (time: number) => {
        const i = lastAtOrBefore(starts, time);
        return i >= 0 && time <= spans[i][1];
      };
    });
    this.trails.setTracks(
      models.map((model, person) => ({
        model,
        colorOf: (i) => (inCompany[person]((model.times[i - 1] + model.times[i]) / 2) ? TOGETHER : person),
        dotColor: person,
      })),
      together.meetings
        .filter((m) => !m.riding)
        .map((m) => ({
          ...project(m.lat, m.lng),
          at: this.model.clock.toPlay(m.from),
          hours: (m.to - m.from) / HOUR,
          color: TOGETHER,
        })),
    );
  }

  protected draw(): void {
    const { seconds, model } = this;
    const { models, together, featured } = this.plan;
    const clamped = Math.min(seconds, model.clock.duration);
    const time = model.clock.toReal(clamped);
    // A dinner in the middle of a trip is the occasion for as long as it lasts.
    const moment = featured.filter((m) => m.from <= time && time <= m.to).sort((a, b) => a.to - a.from - (b.to - b.from))[0] ?? null;
    const miss = together.nearMisses.find((m) => m.from <= time && time <= m.to) ?? null;
    const present = this.members.map((m) => m.from <= time && time <= m.to);
    const heads = models.map((m, person) => ({ ...m.headAt(clamped), mode: person }));
    const hidden = new Set(present.flatMap((here, i) => (here ? [] : [i])));
    if (moment) {
      // People together share one gold dot.
      for (const { people: [i, j], from, to } of together.meetings) {
        if (from > time) break;
        if (to < time || hidden.has(i)) continue;
        heads[i].mode = TOGETHER;
        hidden.add(j);
      }
    }
    const shown = heads.filter((_, i) => !hidden.has(i));
    // The ending is about the gold, and two bright dots would sit on top of it.
    if (seconds > model.clock.duration) shown.length = 0;
    const closing = Math.min(1, Math.max(0, seconds - model.clock.duration) / 1.2);
    const others = together.meetings.length ? 1 - (1 - FADED) * closing : 1;
    this.trails.scene = { now: seconds, heads: shown, only: null, others };
    this.moveTo(seconds);

    // Days go by in a blink, so hold the distance for as long as the place names.
    const slot = Math.min(clamped, Math.floor(clamped / SIGN_SECONDS) * SIGN_SECONDS);
    const [p, q] = models.map((m) => m.headAt(slot)).map(({ x, y }) => unproject(x, y));
    const apart = models.length === 2 && present.every(Boolean) ? kmBetween(p.lat, p.lng, q.lat, q.lng) : null;
    this.options.onFrame({
      seconds,
      progress: seconds / this.duration,
      date: model.localDate(time),
      people: models.map((m, i) => (present[i] ? { where: m.signAt(clamped), destination: m.destinationAt(clamped) } : null)),
      apart,
      moment,
      miss,
      ...soFar(together.shared, time),
      playing: this.playing,
      following: this.following,
      ended: seconds >= this.duration,
    });
  }
}

/** Time and distance shared up to a moment. */
export function soFar(shared: Shared[], time: number): { hours: number; km: number } {
  let hours = 0;
  let km = 0;
  for (const m of shared) {
    if (m.from >= time) break;
    const share = Math.min(1, (time - m.from) / Math.max(1, m.to - m.from));
    hours += (share * (m.to - m.from)) / HOUR;
    km += share * m.km;
  }
  return { hours, km };
}

export function planGroup(tracks: Track[], from: number, to: number): Plan {
  const together = findTogether(tracks, from, to);
  const featured = feature(together.moments);
  const clock = paceFor(tracks, featured, together.nearMisses, from, to);
  const models = tracks.map((t) => new Model(t.replay, from, to, clock));
  return { models, together, featured, shots: planGroupShots(models, together, featured) };
}

/** The occasions worth slowing down for: longer ones, and ones far from home. */
function feature(moments: Moment[]): Moment[] {
  const score = (m: Moment) => (m.away ? 3 : 1) * Math.sqrt(m.hours);
  return [...moments].sort((a, b) => score(b) - score(a)).slice(0, MAX_FEATURED).sort((a, b) => a.from - b.from);
}

function paceFor(tracks: Track[], featured: Moment[], nearMisses: NearMiss[], from: number, to: number): Clock {
  const flights = tracks.flatMap(({ replay: { points } }) =>
    points.flatMap((p, i) =>
      i > 0 && p[3] === FLIGHT && points[i - 1][0] >= from && p[0] <= to ? [{ start: points[i - 1][0], end: p[0] }] : [],
    ),
  );
  const flightSeconds = Math.min(2.4, Math.max(0.6, FLIGHT_BUDGET / Math.max(1, flights.length)));
  const wanted = featured.map((m) => Math.min(8, 2.4 + 0.8 * Math.log2(1 + m.hours / 6)));
  const squeeze = Math.min(1, HOLD_BUDGET / Math.max(1, wanted.reduce((sum, s) => sum + s, 0)));
  const holds: Hold[] = [
    ...flights.map((f) => ({ ...f, seconds: flightSeconds })),
    ...featured.map((m, i) => ({ start: m.from, end: m.to, seconds: Math.max(2, wanted[i] * squeeze) })),
    ...nearMisses.map((m) => ({ start: m.from, end: m.to, seconds: NEAR_SECONDS })),
  ];

  const active = new Set<number>();
  for (const { replay } of tracks) {
    for (const [t] of replay.points) active.add(Math.floor(t / DAY));
    for (const [start, end] of replay.stays) {
      for (let day = Math.floor(start / DAY); day <= Math.floor(end / DAY); day++) active.add(day);
    }
  }
  return groupClock({ start: from, end: to, holds, weight: (t) => (active.has(Math.floor(t / DAY)) ? 1 : 0.1) });
}

/** Keep everyone in view, and move in on people who are together. */
function planGroupShots(models: Model[], together: Together, featured: Moment[]): Shot[] {
  const { clock } = models[0];
  const cores = models.map(coreBounds);
  const flights = mergeSpans(models.flatMap((m) => m.flights.map((f): Span => [m.at[f.from], m.at[f.from + 1]])));
  const holds = [...featured, ...together.nearMisses].map((m) => ({
    span: [clock.toPlay(m.from), clock.toPlay(m.to)] as Span,
    people: m.people as number[],
  }));
  const within = (spans: Span[], t: number) => spans.some(([start, end]) => start <= t && t < end);

  const cuts = [...new Set([0, clock.duration, ...flights.flat(), ...holds.flatMap((h) => h.span)])].sort((a, b) => a - b);
  const shots: Shot[] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [from, to] = [cuts[i], cuts[i + 1]];
    if (to - from < 1e-6) continue;
    const middle = (from + to) / 2;
    const flight = within(flights, middle);
    // Only the people in the shortest one, if several run at once.
    const [held] = holds
      .filter((h) => within([h.span], middle))
      .sort((a, b) => a.span[1] - a.span[0] - (b.span[1] - b.span[0]));
    const pieces = flight ? 1 : Math.max(1, Math.round((to - from) / SHOT_SECONDS));
    for (let k = 0; k < pieces; k++) {
      const start = from + ((to - from) * k) / pieces;
      const end = from + ((to - from) * (k + 1)) / pieces;
      const bounds = models
        .map((m, person) => ({ m, person }))
        .filter(({ person }) => !held || held.people.includes(person))
        .map(({ m, person }) => boundsDuring(m, held ? null : cores[person], start, end))
        .reduce((all, b) => union(all, beside(b, all)));
      shots.push({ start, end, bounds: atLeast(bounds, (flight ? 100 : held ? 3 : 10) * KM), flight });
    }
  }
  shots.push({
    start: clock.duration,
    end: clock.duration + CLOSING_SECONDS,
    bounds: atLeast(closingBounds(models, together), 6 * KM),
    flight: false,
  });
  return mergeSimilar(absorbShort(shots));
}

type Span = [number, number];

function mergeSpans(spans: Span[]): Span[] {
  const out: Span[] = [];
  for (const [start, end] of spans.sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else out.push([start, end]);
  }
  return out;
}

/** Everywhere one person is between two playback seconds. */
function boundsDuring(model: Model, cores: Bounds[] | null, start: number, end: number): Bounds {
  const first = Math.max(0, lastAtOrBefore(model.at, start));
  // A point reached exactly at the end belongs to the next shot.
  const last = Math.max(first, lastAtOrBefore(model.at, end - 1e-6));
  const flown = model.flights.filter((f) => model.at[f.from] < end - 1e-6 && model.at[f.from + 1] > start + 1e-6);
  if (cores && !flown.length) return groundBounds(model, cores, first, last);
  const bounds = emptyBounds();
  for (let i = first; i <= last; i++) extend(bounds, model.x[i], model.y[i]);
  for (const { arc } of flown) for (const p of arc) extend(bounds, p.x, p.y);
  // Somewhere on the way to the next point.
  const head = model.headAt(end);
  return extend(bounds, nearestCopy(head.x, (bounds.x0 + bounds.x1) / 2), head.y);
}

/** The copy of `b` nearest to `a`, for friends on either side of the date line. */
function beside(b: Bounds, a: Bounds): Bounds {
  const middle = (b.x0 + b.x1) / 2;
  const by = nearestCopy(middle, (a.x0 + a.x1) / 2) - middle;
  return { ...b, x0: b.x0 + by, x1: b.x1 + by };
}

/** Everywhere they were together, or everywhere they went if they never were. */
function closingBounds(models: Model[], { meetings }: Together): Bounds {
  const bounds = emptyBounds();
  for (const { people: [person], from, to, lat, lng } of meetings) {
    const p = project(lat, lng);
    extend(bounds, p.x, p.y);
    const { times, x, y } = models[person];
    const last = lastAtOrBefore(times, to);
    for (let i = Math.max(0, lastAtOrBefore(times, from)) + 1; i <= last; i++) extend(bounds, x[i], y[i]);
  }
  if (!meetings.length) for (const m of models) for (let i = 0; i < m.count; i++) extend(bounds, m.x[i], m.y[i]);
  return bounds;
}
