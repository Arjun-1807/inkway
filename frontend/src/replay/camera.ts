import { atLeast, emptyBounds, extend, lastAtOrBefore, nearestCopy, union, type Bounds } from "./geo";
import type { Model } from "./model";
import { FLIGHT, STILL } from "./modes";

/** Centre of the screen in world units, and MapLibre zoom. */
export interface View {
  x: number;
  y: number;
  zoom: number;
}

export interface Viewport {
  width: number;
  height: number;
  /** Space covered by panels, in pixels. */
  padding: {
    top: number;
    right: number;
    bottom: number;
    left: number;
    /** Used instead of `top` for the last shot, when a bigger panel comes up. */
    closingTop?: number;
  };
}

export interface Shot {
  start: number;
  end: number;
  bounds: Bounds;
  flight: boolean;
}

const TILE = 512;
const MAX_ZOOM = 14;
export const KM = 1 / 40075;
const SHOT_SECONDS = 1.6;
/** Shots shorter than this would only make the camera lurch in and out. */
const MIN_SHOT_SECONDS = 1;
/** Extra time at the end, holding on everywhere you went. */
export const CLOSING_SECONDS = 2.5;

/**
 * Plan the camera as a list of still shots, before anything plays.
 *
 * Because the plan is fixed, the view depends only on the playback time. Seeking and
 * playing land on the same frame, and nothing drifts while the traveller stands still.
 *
 * With `only`, the closing shot fits that way of travelling instead of everything.
 */
export function planShots(model: Model, only: number | null = null): Shot[] {
  const { at, count, flights, clock } = model;
  const cores = coreBounds(model);
  const shots: Shot[] = [];

  const addGround = (from: number, to: number) => {
    if (to - from < 1e-6) return;
    const pieces = Math.max(1, Math.round((to - from) / SHOT_SECONDS));
    for (let k = 0; k < pieces; k++) {
      const start = from + ((to - from) * k) / pieces;
      const end = from + ((to - from) * (k + 1)) / pieces;
      const first = Math.max(0, lastAtOrBefore(at, start));
      let last = Math.max(first, lastAtOrBefore(at, end));
      // Include where they're heading, unless that's a flight with its own shot.
      if (k < pieces - 1 && last + 1 < count) last++;
      shots.push({ start, end, bounds: groundBounds(model, cores, first, last), flight: false });
    }
  };

  let cursor = 0;
  for (const { from, arc } of flights) {
    addGround(cursor, at[from]);
    const bounds = arc.reduce((b, p) => extend(b, p.x, p.y), emptyBounds());
    shots.push({ start: at[from], end: at[from + 1], bounds: atLeast(bounds, 100 * KM), flight: true });
    cursor = at[from + 1];
  }
  addGround(cursor, clock.duration);

  shots.push({
    start: clock.duration,
    end: clock.duration + CLOSING_SECONDS,
    bounds: atLeast(closingBounds(model, only), 6 * KM),
    flight: false,
  });
  return mergeSimilar(absorbShort(shots));
}

function closingBounds(model: Model, only: number | null): Bounds {
  const bounds = emptyBounds();
  const include = (i: number) => extend(bounds, model.x[i], model.y[i]);
  if (only === FLIGHT) {
    for (const { arc } of model.flights) for (const p of arc) extend(bounds, p.x, p.y);
  } else if (only !== null) {
    for (let i = 1; i < model.count; i++) {
      if (model.mode[i] !== only) continue;
      include(i - 1);
      include(i);
    }
  }
  if (!Number.isFinite(bounds.x0)) for (let i = 0; i < model.count; i++) include(i);
  return bounds;
}

/** For each place lived in, the area most journeys fall inside. */
export function coreBounds(model: Model): Bounds[] {
  return model.replay.bases.map((_, base) => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < model.count; i++) {
      if (model.base[i] !== base || model.away[i] || model.mode[i] === STILL) continue;
      xs.push(model.x[i]);
      ys.push(model.y[i]);
    }
    if (!xs.length) return emptyBounds();
    xs.sort((a, b) => a - b);
    ys.sort((a, b) => a - b);
    const at = (sorted: number[], q: number) => sorted[Math.floor(q * (sorted.length - 1))];
    return atLeast({ x0: at(xs, 0.03), y0: at(ys, 0.03), x1: at(xs, 0.97), y1: at(ys, 0.97) }, 6 * KM);
  });
}

export function groundBounds(model: Model, cores: Bounds[], first: number, last: number): Bounds {
  const bounds = emptyBounds();
  let away = 0;
  for (let i = first; i <= last; i++) {
    extend(bounds, model.x[i], model.y[i]);
    away += model.away[i];
  }
  const core = cores[model.base[first]];
  if (away === 0 && Number.isFinite(core.x0)) {
    const slackX = (core.x1 - core.x0) * 0.1;
    const slackY = (core.y1 - core.y0) * 0.1;
    const fits =
      bounds.x0 >= core.x0 - slackX &&
      bounds.x1 <= core.x1 + slackX &&
      bounds.y0 >= core.y0 - slackY &&
      bounds.y1 <= core.y1 + slackY;
    return fits ? core : union(core, bounds);
  }
  return atLeast(bounds, 10 * KM);
}

const size = (b: Bounds) => Math.max(b.x1 - b.x0, b.y1 - b.y0);

/** Fold brief stops, such as a layover, into the flight beside them. */
export function absorbShort(shots: Shot[]): Shot[] {
  const out: Shot[] = [];
  let pending: number | null = null;
  shots.forEach((shot, i) => {
    const previous = out[out.length - 1];
    if (!shot.flight && shot.end - shot.start < MIN_SHOT_SECONDS) {
      if (previous?.flight) {
        previous.end = shot.end;
        return;
      }
      if (shots[i + 1]?.flight) {
        pending = shot.start;
        return;
      }
      if (previous) {
        previous.bounds = union(previous.bounds, shot.bounds);
        previous.end = shot.end;
        return;
      }
    }
    out.push({ ...shot, start: pending ?? shot.start });
    pending = null;
  });
  return out;
}

/** Hold one shot where two in a row would look nearly the same. */
export function mergeSimilar(shots: Shot[]): Shot[] {
  const out: Shot[] = [];
  for (const shot of shots) {
    const previous = out[out.length - 1];
    if (previous && !previous.flight && !shot.flight) {
      const both = union(previous.bounds, shot.bounds);
      const growth = size(both) / Math.min(size(previous.bounds), size(shot.bounds));
      if (growth < 1.6) {
        previous.bounds = both;
        previous.end = shot.end;
        continue;
      }
    }
    out.push({ ...shot });
  }
  return out;
}

function frame(bounds: Bounds, { width, height, padding }: Viewport): View {
  const w = Math.max(80, width - padding.left - padding.right);
  const h = Math.max(80, height - padding.top - padding.bottom);
  const scale = Math.min(w / (bounds.x1 - bounds.x0), h / (bounds.y1 - bounds.y0)) * 0.88;
  const zoom = Math.max(0, Math.min(MAX_ZOOM, Math.log2(scale / TILE)));
  const world = TILE * 2 ** zoom;
  return {
    x: (bounds.x0 + bounds.x1) / 2 + (padding.right - padding.left) / 2 / world,
    y: (bounds.y0 + bounds.y1) / 2 + (padding.bottom - padding.top) / 2 / world,
    zoom,
  };
}

/** Ease between two views. Zooming keeps one spot fixed on screen instead of sliding. */
export function blend(a: View, b: View, t: number, screen: number): View {
  const e = t * t * t * (t * (6 * t - 15) + 10);
  const bx = nearestCopy(b.x, a.x);
  const widthA = 2 ** -a.zoom;
  const widthB = 2 ** -b.zoom;
  let zoom = a.zoom + (b.zoom - a.zoom) * e;
  const k = Math.abs(b.zoom - a.zoom) > 0.3 ? (2 ** -zoom - widthA) / (widthB - widthA) : e;
  // A long hop at the same zoom pulls back first, so you can see where it's going.
  const screens = (Math.hypot(bx - a.x, b.y - a.y) * TILE) / (screen * Math.max(widthA, widthB));
  if (screens > 1) zoom -= Math.min(4, Math.log2(screens)) * Math.sin(Math.PI * e) ** 2;
  return { x: a.x + (bx - a.x) * k, y: a.y + (b.y - a.y) * k, zoom: Math.max(0, zoom) };
}

export class Camera {
  private views: View[] = [];
  private readonly starts: number[];
  private screen = 1;

  constructor(private readonly shots: Shot[]) {
    this.starts = shots.map((s) => s.start);
  }

  layout(viewport: Viewport): void {
    const { padding } = viewport;
    const closing = { ...viewport, padding: { ...padding, top: padding.closingTop ?? padding.top } };
    this.views = this.shots.map((s, i) => frame(s.bounds, i === this.shots.length - 1 ? closing : viewport));
    this.screen = Math.max(200, Math.min(viewport.width, viewport.height));
  }

  viewAt(seconds: number): View {
    const i = Math.max(0, lastAtOrBefore(this.starts, seconds));
    if (i + 1 < this.shots.length) {
      const [lead, tail] = this.cut(i);
      const t = (seconds - (this.starts[i + 1] - lead)) / (lead + tail);
      if (t > 0) return blend(this.views[i], this.views[i + 1], t, this.screen);
    }
    if (i > 0) {
      const [lead, tail] = this.cut(i - 1);
      const t = (seconds - (this.starts[i] - lead)) / (lead + tail);
      if (t < 1) return blend(this.views[i - 1], this.views[i], t, this.screen);
    }
    return this.views[i];
  }

  /** How long the move from shot i to the next runs before and after the cut. */
  private cut(i: number): [number, number] {
    const a = this.shots[i];
    const b = this.shots[i + 1];
    // Pull out before take-off. After landing, stay a moment, then move in.
    const [lead, tail] = b.flight ? [0.9, 0.15] : a.flight ? [0.15, 1.2] : [0.6, 0.6];
    return [Math.min(lead, (a.end - a.start) / 2), Math.min(tail, (b.end - b.start) / 2)];
  }
}
