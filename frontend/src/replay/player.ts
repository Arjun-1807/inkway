import { Camera, planShots } from "./camera";
import { Model, type Stats, type Whereabouts } from "./model";
import { Playback, type PlaybackFrame, type PlaybackOptions } from "./playback";
import { TrailLayer } from "./trails";
import type { Replay } from "./types";

/** Ways of travelling that cover less than this aren't listed. */
export const SHOWN_KM = 1;

export interface Frame extends PlaybackFrame {
  where: Whereabouts;
  /** Set while flying: where the plane is going. */
  destination: Whereabouts | null;
  mode: number;
  stats: Stats;
  /** The one way of travelling being shown, or null for all. */
  only: number | null;
  /** The whole range is on screen: at the end, or before playing with one mode picked. */
  overview: boolean;
}

export interface PlayerOptions extends PlaybackOptions<Frame> {
  replay: Replay;
  range?: [number, number];
}

/** Runs one person's replay on a map. */
export class Player extends Playback<Frame> {
  model: Model;
  protected readonly trails = new TrailLayer();
  protected camera: Camera;
  private readonly replay: Replay;
  private only: number | null = null;

  constructor(options: PlayerOptions) {
    super(options);
    this.replay = options.replay;
    this.model = new Model(options.replay, ...(options.range ?? []));
    this.camera = new Camera(planShots(this.model));
    this.trails.setModel(this.model);
  }

  setRange(from: number, to: number): void {
    this.model = new Model(this.replay, from, to);
    if (this.only !== null && this.model.statsAt(this.model.clock.duration).byMode[this.only] < SHOWN_KM) this.only = null;
    this.camera = new Camera(planShots(this.model, this.only));
    this.trails.setModel(this.model);
    this.layout();
    this.seek(0);
  }

  /** Show one way of travelling, or all of them with null. Playback carries on as it was. */
  setOnly(only: number | null): void {
    this.only = only;
    this.camera = new Camera(planShots(this.model, only));
    this.layout();
    // Bring the routes into view, unless that would pull the map away mid-replay.
    if (this.seconds === 0 || this.seconds >= this.duration) this.following = true;
    this.draw();
  }

  protected draw(): void {
    const { model, seconds, only } = this;
    // Before playing there are no trails yet, so show all of the chosen ones at once.
    const preview = only !== null && seconds === 0 && !this.playing && !this.options.recording;
    const end = this.duration;
    const clamped = Math.min(seconds, model.clock.duration);
    const head = model.headAt(clamped);
    // Past the end, `now` keeps running so the last trail fades like the rest.
    this.trails.scene = preview ? { now: end, heads: [], only } : { now: seconds, heads: [head], only };
    this.moveTo(preview ? end : seconds);
    const time = model.clock.toReal(clamped);
    this.options.onFrame({
      seconds,
      progress: seconds / this.duration,
      date: model.localDate(time),
      where: model.signAt(clamped),
      destination: model.destinationAt(clamped),
      mode: head.mode,
      stats: model.statsAt(preview ? end : clamped),
      playing: this.playing,
      following: this.following,
      ended: seconds >= end,
      only,
      overview: preview || seconds >= end,
    });
  }
}
