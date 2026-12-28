import { lastAtOrBefore } from "./geo";

export interface ClockInput {
  start: number;
  end: number;
  flights: { start: number; end: number }[];
  /** Relative pace of the hour starting at this time. 2 means twice as long on screen. */
  weight: (time: number) => number;
}

const HOUR = 3600;
const DAY = 86400;

/** Maps seconds of playback to seconds of real life. */
export class Clock {
  readonly duration: number;

  /** Matching moments in real life and in playback, both in order. */
  constructor(
    private readonly real: number[],
    private readonly play: number[],
  ) {
    this.duration = play[play.length - 1];
  }

  toReal(seconds: number): number {
    return interpolate(this.play, this.real, seconds);
  }

  toPlay(time: number): number {
    return interpolate(this.real, this.play, time);
  }
}

/** Screen time for a stretch of this many days, not counting flights. */
const groundTime = (days: number) => Math.min(180, Math.max(12, 64 * Math.sqrt(days / 365)));

/** Every hour from start to end, plus the exact moments where the pace changes. */
function cutsBetween(start: number, end: number, extra: number[]): number[] {
  const cuts = new Set<number>([start, end]);
  for (let t = Math.ceil(start / HOUR) * HOUR; t < end; t += HOUR) cuts.add(t);
  for (const t of extra) cuts.add(t);
  return [...cuts].filter((t) => t >= start && t <= end).sort((a, b) => a - b);
}

function clockFrom(real: number[], seconds: number[]): Clock {
  const play = [0];
  for (const s of seconds) play.push(play[play.length - 1] + s);
  return new Clock(real, play);
}

/**
 * The pace for one person.
 *
 * Real time can't run evenly: a flight would be over in a few frames, and a week away
 * would pass as fast as a week at home. So each hour gets a weight, and flights get a
 * fixed amount of screen time.
 */
export function soloClock({ start, end, flights, weight }: ClockInput): Clock {
  const groundSeconds = groundTime(Math.max(1, (end - start) / DAY));
  const flightSeconds = Math.min(3.2, Math.max(0.8, 45 / Math.max(1, flights.length)));
  const real = cutsBetween(start, end, flights.flatMap((f) => [f.start, f.end]));

  const flightStarts = flights.map((f) => f.start);
  const spans = real.slice(1).map((to, i) => {
    const from = real[i];
    const flight = flights[lastAtOrBefore(flightStarts, from)];
    const flying = flight !== undefined && to <= flight.end;
    const share = (to - from) / Math.max(1, flying ? flight.end - flight.start : HOUR);
    return { flying, amount: flying ? share * flightSeconds : share * weight(from) };
  });
  const ground = spans.reduce((sum, s) => sum + (s.flying ? 0 : s.amount), 0) || 1;
  return clockFrom(real, spans.map((s) => (s.flying ? s.amount : (s.amount / ground) * groundSeconds)));
}

/** A stretch of real time that gets at least this many seconds on screen. */
export interface Hold {
  start: number;
  end: number;
  seconds: number;
}

/** The pace for people sharing a map: quick while they're apart, with time held for what matters. Holds may overlap. */
export function groupClock({ start, end, holds, weight }: Omit<ClockInput, "flights"> & { holds: Hold[] }): Clock {
  const real = cutsBetween(start, end, holds.flatMap((h) => [h.start, h.end]));
  const weights = real.slice(1).map((to, i) => ((to - real[i]) / HOUR) * weight(real[i]));
  const total = weights.reduce((sum, w) => sum + w, 0) || 1;
  const ground = groundTime(Math.max(1, (end - start) / DAY)) * 0.6;
  const seconds = weights.map((w) => (w / total) * ground);
  for (const hold of holds) {
    for (let i = Math.max(0, lastAtOrBefore(real, hold.start)); i < seconds.length && real[i] < hold.end; i++) {
      if (real[i] < hold.start) continue;
      const share = (real[i + 1] - real[i]) / Math.max(1, hold.end - hold.start);
      seconds[i] = Math.max(seconds[i], share * hold.seconds);
    }
  }
  return clockFrom(real, seconds);
}

function interpolate(from: number[], to: number[], value: number): number {
  const last = from.length - 1;
  if (value <= from[0]) return to[0];
  if (value >= from[last]) return to[last];
  const i = lastAtOrBefore(from, value);
  const span = from[i + 1] - from[i];
  return span > 0 ? to[i] + ((to[i + 1] - to[i]) * (value - from[i])) / span : to[i];
}
