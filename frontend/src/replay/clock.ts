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

/**
 * Maps seconds of playback to seconds of real life.
 *
 * Real time can't run evenly: a flight would be over in a few frames, and a week away
 * would pass as fast as a week at home. So each hour gets a weight, and flights get a
 * fixed amount of screen time.
 */
export class Clock {
  readonly duration: number;
  private readonly real: number[];
  private readonly play: number[];

  constructor({ start, end, flights, weight }: ClockInput) {
    const days = Math.max(1, (end - start) / DAY);
    const groundSeconds = Math.min(180, Math.max(12, 64 * Math.sqrt(days / 365)));
    const flightSeconds = Math.min(3.2, Math.max(0.8, 45 / Math.max(1, flights.length)));

    const cuts = new Set<number>([start, end]);
    for (let t = Math.ceil(start / HOUR) * HOUR; t < end; t += HOUR) cuts.add(t);
    for (const f of flights) cuts.add(f.start).add(f.end);
    this.real = [...cuts].filter((t) => t >= start && t <= end).sort((a, b) => a - b);

    const flightStarts = flights.map((f) => f.start);
    const spans = this.real.slice(1).map((to, i) => {
      const from = this.real[i];
      const flight = flights[lastAtOrBefore(flightStarts, from)];
      const flying = flight !== undefined && to <= flight.end;
      const share = (to - from) / Math.max(1, flying ? flight.end - flight.start : HOUR);
      return { flying, amount: flying ? share * flightSeconds : share * weight(from) };
    });
    const ground = spans.reduce((sum, s) => sum + (s.flying ? 0 : s.amount), 0) || 1;

    this.play = [0];
    for (const s of spans) {
      const seconds = s.flying ? s.amount : (s.amount / ground) * groundSeconds;
      this.play.push(this.play[this.play.length - 1] + seconds);
    }
    this.duration = this.play[this.play.length - 1];
  }

  toReal(seconds: number): number {
    return interpolate(this.play, this.real, seconds);
  }

  toPlay(time: number): number {
    return interpolate(this.real, this.play, time);
  }
}

function interpolate(from: number[], to: number[], value: number): number {
  const last = from.length - 1;
  if (value <= from[0]) return to[0];
  if (value >= from[last]) return to[last];
  const i = lastAtOrBefore(from, value);
  const span = from[i + 1] - from[i];
  return span > 0 ? to[i] + ((to[i + 1] - to[i]) * (value - from[i])) / span : to[i];
}
