/** Web Mercator, scaled so the world is 1 wide. x grows east, y grows south. */
export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const RAD = Math.PI / 180;
const MAX_LAT = 85.0511;

export function project(lat: number, lng: number): Point {
  const phi = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * RAD;
  return {
    x: lng / 360 + 0.5,
    y: 0.5 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / (2 * Math.PI),
  };
}

export function unproject(x: number, y: number): { lat: number; lng: number } {
  return {
    lat: (2 * Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) - Math.PI / 2) / RAD,
    lng: (x - 0.5) * 360,
  };
}

export function kmBetween(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const h =
    Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 +
    Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lng2 - lng1) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The copy of `x` closest to `ref`, for lines that cross the date line. */
export const nearestCopy = (x: number, ref: number) => x + Math.round(ref - x);

export const emptyBounds = (): Bounds => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });

export function extend(b: Bounds, x: number, y: number): Bounds {
  b.x0 = Math.min(b.x0, x);
  b.y0 = Math.min(b.y0, y);
  b.x1 = Math.max(b.x1, x);
  b.y1 = Math.max(b.y1, y);
  return b;
}

export const union = (a: Bounds, b: Bounds): Bounds => ({
  x0: Math.min(a.x0, b.x0),
  y0: Math.min(a.y0, b.y0),
  x1: Math.max(a.x1, b.x1),
  y1: Math.max(a.y1, b.y1),
});

/** Grow to at least `size` across, keeping the centre. */
export function atLeast(b: Bounds, size: number): Bounds {
  const px = Math.max(0, size - (b.x1 - b.x0)) / 2;
  const py = Math.max(0, size - (b.y1 - b.y0)) / 2;
  return { x0: b.x0 - px, y0: b.y0 - py, x1: b.x1 + px, y1: b.y1 + py };
}

/**
 * A flight path: the great circle, bowed slightly to the left of travel so that an
 * outbound and a return flight don't sit on top of each other.
 */
export function flightArc(lat1: number, lng1: number, lat2: number, lng2: number, steps = 64): Point[] {
  const vec = (lat: number, lng: number) => [
    Math.cos(lat * RAD) * Math.cos(lng * RAD),
    Math.cos(lat * RAD) * Math.sin(lng * RAD),
    Math.sin(lat * RAD),
  ];
  const a = vec(lat1, lng1);
  const b = vec(lat2, lng2);
  const angle = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
  const sin = Math.sin(angle) || 1e-9;
  const line: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const ka = Math.sin((1 - f) * angle) / sin;
    const kb = Math.sin(f * angle) / sin;
    const [vx, vy, vz] = [0, 1, 2].map((k) => a[k] * ka + b[k] * kb);
    const p = project(Math.atan2(vz, Math.hypot(vx, vy)) / RAD, Math.atan2(vy, vx) / RAD);
    if (i > 0) p.x = nearestCopy(p.x, line[i - 1].x);
    line.push(p);
  }
  const dx = line[steps].x - line[0].x;
  const dy = line[steps].y - line[0].y;
  return line.map((p, i) => {
    const bow = 0.07 * Math.sin((Math.PI * i) / steps);
    return { x: p.x + dy * bow, y: p.y - dx * bow };
  });
}

/** Index of the last entry <= value in a sorted array, or -1. */
export function lastAtOrBefore(sorted: ArrayLike<number>, value: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= value) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}
