/** Works out how the pin writes the strokes in lettering.ts. */

type Point = [number, number];

const CURVE_STEPS = 16;

/** The corners of an SVG path made of M, L and C, with curves cut into short lines. */
function flatten(d: string): Point[] {
  const points: Point[] = [];
  for (const [, command, rest] of d.matchAll(/([MLC])([^MLC]*)/g)) {
    const n = rest.trim().split(/\s+/).map(Number);
    if (command === "M" || command === "L") {
      for (let i = 0; i < n.length; i += 2) points.push([n[i], n[i + 1]]);
      continue;
    }
    const curve: Point[] = [points[points.length - 1]];
    for (let i = 0; i < n.length; i += 2) curve.push([n[i], n[i + 1]]);
    for (let s = 1; s <= CURVE_STEPS; s++) {
      let at = curve;
      while (at.length > 1) {
        at = at.slice(1).map(([x, y], i) => {
          const [px, py] = at[i];
          return [px + ((x - px) * s) / CURVE_STEPS, py + ((y - py) * s) / CURVE_STEPS];
        });
      }
      points.push(at[0]);
    }
  }
  return points.filter(([x, y], i) => i === 0 || x !== points[i - 1][0] || y !== points[i - 1][1]);
}

export interface Path {
  length: number;
  at(distance: number): Point;
}

export function measure(d: string): Path {
  const points = flatten(d);
  const upTo = [0];
  for (let i = 1; i < points.length; i++) {
    upTo.push(upTo[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  const length = upTo[upTo.length - 1];
  return {
    length,
    at(distance) {
      const along = Math.min(Math.max(distance, 0), length);
      const i = Math.max(1, upTo.findIndex((l) => l >= along));
      const t = (along - upTo[i - 1]) / (upTo[i] - upTo[i - 1]);
      const [ax, ay] = points[i - 1];
      const [bx, by] = points[i];
      return [ax + (bx - ax) * t, ay + (by - ay) * t];
    },
  };
}

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.min(Math.max(t, 0), 1);

const ARRIVE = 450;
const LEAVE = 500;
const WRITING = 2600;
/** Extra time for each move between strokes, which also takes longer the further it goes. */
const HOP = 60;
const HOP_SPEED = 9;

export interface Pen {
  x: number;
  y: number;
  opacity: number;
  /** How much of each stroke is drawn, 0 to 1. */
  drawn: number[];
}

export interface Script {
  duration: number;
  at(ms: number): Pen;
}

/** Writes strokes one after another, at an even speed, hopping between them. */
export function script(strokes: string[]): Script {
  const paths = strokes.map(measure);
  const total = paths.reduce((sum, p) => sum + p.length, 0);
  let clock = ARRIVE;
  const parts = paths.map((path, i) => {
    const from = i > 0 ? paths[i - 1].at(Infinity) : null;
    const to = path.at(0);
    const hop = from ? HOP + Math.hypot(to[0] - from[0], to[1] - from[1]) / HOP_SPEED : 0;
    const start = clock + hop;
    const end = start + (WRITING * path.length) / total;
    const part = { path, from, to, hopStart: clock, start, end };
    clock = end;
    return part;
  });
  const written = clock;

  return {
    duration: written + LEAVE,
    at(ms) {
      const drawn = parts.map((p) => ease(clamp((ms - p.start) / (p.end - p.start))));
      if (ms < ARRIVE) {
        const t = ease(clamp(ms / ARRIVE));
        const [x, y] = parts[0].to;
        return { x, y: y - (1 - t) * 260, opacity: t, drawn };
      }
      if (ms >= written) {
        const t = ease(clamp((ms - written) / LEAVE));
        const [x, y] = parts[parts.length - 1].path.at(Infinity);
        return { x, y: y - t * 260, opacity: 1 - t, drawn };
      }
      const i = parts.findIndex((p) => ms < p.end);
      const { path, from, to, hopStart, start } = parts[i];
      if (from && ms < start) {
        const u = (ms - hopStart) / (start - hopStart);
        const t = ease(u);
        const lift = Math.sin(Math.PI * u) * 70;
        return { x: from[0] + (to[0] - from[0]) * t, y: from[1] + (to[1] - from[1]) * t - lift, opacity: 1, drawn };
      }
      const [x, y] = path.at(drawn[i] * path.length);
      return { x, y, opacity: 1, drawn };
    },
  };
}

/** Calls `frame` with the time so far until `duration`, always ending exactly on it. Returns a way to stop. */
export function play(duration: number, frame: (ms: number) => void): () => void {
  let start: number | undefined;
  let id = requestAnimationFrame(function tick(now) {
    start ??= now;
    const ms = Math.min(now - start, duration);
    frame(ms);
    if (ms < duration) id = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(id);
}
