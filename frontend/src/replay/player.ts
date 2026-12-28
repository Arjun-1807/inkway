import type { Map as MapLibreMap } from "maplibre-gl";
import { Camera, CLOSING_SECONDS, planShots, type Viewport } from "./camera";
import { unproject } from "./geo";
import { FIRST_LABEL, MAP_STYLE } from "./map-style";
import { Model, type Stats, type Whereabouts } from "./model";
import { TrailLayer } from "./trails";
import type { Replay } from "./types";

/** Ways of travelling that cover less than this aren't listed. */
export const SHOWN_KM = 1;
const CAPTURE_TIMEOUT_MS = 8000;

export interface Frame {
  seconds: number;
  progress: number;
  date: Date;
  where: Whereabouts;
  /** Set while flying: where the plane is going. */
  destination: Whereabouts | null;
  mode: number;
  stats: Stats;
  playing: boolean;
  following: boolean;
  ended: boolean;
  /** The one way of travelling being shown, or null for all. */
  only: number | null;
  /** The whole range is on screen: at the end, or before playing with one mode picked. */
  overview: boolean;
}

export interface PlayerOptions {
  container: HTMLElement;
  replay: Replay;
  range?: [number, number];
  interactive: boolean;
  /** Draw for capture(): the same size on every screen, with no fades to wait for. */
  recording?: boolean;
  padding: () => Viewport["padding"];
  onFrame: (frame: Frame) => void;
  onError: (message: string) => void;
}

/** Runs a replay on a map. Knows nothing about React; it reports through `onFrame`. */
export class Player {
  model: Model;
  private speed = 1;
  private loop = false;
  private only: number | null = null;
  private map: MapLibreMap | null = null;
  private readonly trails = new TrailLayer();
  private camera: Camera;
  private seconds = 0;
  private playing = false;
  private following = true;
  private lastTick = 0;
  private raf = 0;
  private destroyed = false;
  private resizer: ResizeObserver | null = null;

  constructor(private readonly options: PlayerOptions) {
    this.model = new Model(options.replay, ...(options.range ?? []));
    this.camera = new Camera(planShots(this.model));
    this.trails.setModel(this.model);
  }

  /** Playback position, in seconds. */
  get position(): number {
    return this.seconds;
  }

  setSpeed(speed: number): void {
    this.speed = speed;
  }

  setLoop(loop: boolean): void {
    this.loop = loop;
  }

  get duration(): number {
    return this.model.clock.duration + CLOSING_SECONDS;
  }

  async start(): Promise<void> {
    const { container, interactive, recording, onError } = this.options;
    const maplibre = await import("maplibre-gl");
    if (this.destroyed) return;
    maplibre.setWorkerUrl(new URL("/maplibre/maplibre-gl-worker.mjs", location.href).href);
    this.layout();
    const view = this.camera.viewAt(this.seconds);
    try {
      this.map = new maplibre.Map({
        container,
        style: MAP_STYLE,
        center: unproject(view.x, view.y),
        zoom: view.zoom,
        interactive,
        attributionControl: { compact: true },
        pitchWithRotate: false,
        dragRotate: false,
        maxPitch: 0,
        fadeDuration: recording ? 0 : 150,
        ...(recording && { pixelRatio: 1 }),
      });
    } catch {
      onError("Your browser can't draw this map. Turn on hardware acceleration, or try another browser.");
      return;
    }
    const map = this.map;
    map.touchZoomRotate.disableRotation();
    map.keyboard.disable();
    map.once("idle", () => this.tidyCredit());
    map.on("style.load", () => {
      map.addLayer(this.trails, FIRST_LABEL);
      this.draw();
    });
    if (interactive) {
      const takeOver = () => {
        if (!this.following) return;
        this.following = false;
        this.draw();
      };
      map.on("dragstart", takeOver);
      map.on("wheel", takeOver);
      map.on("dblclick", takeOver);
      map.on("touchstart", (e) => {
        if (e.points.length > 1) takeOver();
      });
    }
    this.resizer = new ResizeObserver(() => {
      map.resize();
      this.tidyCredit();
      this.layout();
      this.draw();
    });
    this.resizer.observe(container);
    this.draw();
  }

  setRange(from: number, to: number): void {
    this.model = new Model(this.options.replay, from, to);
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

  play(): void {
    if (this.seconds >= this.duration) this.seconds = 0;
    this.playing = true;
    this.following = true;
    this.lastTick = 0;
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.tick);
    this.draw();
  }

  pause(): void {
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.draw();
  }

  toggle(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  seek(seconds: number): void {
    this.seconds = Math.max(0, Math.min(this.duration, seconds));
    this.following = true;
    this.draw();
  }

  /**
   * Show one moment, wait for its map tiles, and pass the canvas to `read`. The browser clears
   * the canvas right after drawing, so `read` has to copy it before returning.
   */
  capture(seconds: number, signal: AbortSignal, read: (canvas: HTMLCanvasElement) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const { map } = this;
      if (!map || signal.aborted) return reject(new Error("Recording stopped."));
      const stop = () => {
        clearTimeout(timer);
        map.off("idle", take);
        map.off("render", take);
        signal.removeEventListener("abort", abort);
      };
      const take = () => {
        stop();
        try {
          read(map.getCanvas());
          resolve();
        } catch (e) {
          reject(e);
        }
      };
      const abort = () => {
        stop();
        reject(new Error("Recording stopped."));
      };
      // On a poor connection, a frame with a tile missing beats never finishing.
      const timer = setTimeout(() => {
        map.on("render", take);
        map.triggerRepaint();
      }, CAPTURE_TIMEOUT_MS);
      signal.addEventListener("abort", abort);
      map.on("idle", take);
      this.seek(seconds);
    });
  }

  follow(): void {
    this.following = true;
    this.draw();
  }

  /** Call after changing the padding or the size of the container. */
  layout(): void {
    const { container, padding } = this.options;
    this.camera.layout({ width: container.clientWidth, height: container.clientHeight, padding: padding() });
  }

  /** In a narrow frame the open map credit covers too much. It stays one tap away. */
  private tidyCredit(): void {
    const { container } = this.options;
    if (container.clientWidth >= 700) return;
    const credit = container.querySelector(".maplibregl-ctrl-attrib");
    credit?.classList.remove("maplibregl-compact-show");
    credit?.removeAttribute("open");
  }

  redraw(): void {
    this.layout();
    this.draw();
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.resizer?.disconnect();
    this.map?.remove();
    this.map = null;
  }

  private readonly tick = (now: number) => {
    // After a stall or a hidden tab, carry on from here instead of leaping ahead.
    const dt = this.lastTick ? Math.min(0.1, (now - this.lastTick) / 1000) : 0;
    this.lastTick = now;
    this.seconds += dt * this.speed;
    if (this.seconds >= this.duration) {
      if (this.loop) this.seconds = 0;
      else {
        this.seconds = this.duration;
        this.playing = false;
      }
    }
    this.draw();
    if (this.playing) this.raf = requestAnimationFrame(this.tick);
  };

  private draw(): void {
    const { model, seconds, only } = this;
    // Before playing there are no trails yet, so show all of the chosen ones at once.
    const preview = only !== null && seconds === 0 && !this.playing && !this.options.recording;
    const end = this.duration;
    const clamped = Math.min(seconds, model.clock.duration);
    const head = model.headAt(clamped);
    // Past the end, `now` keeps running so the last trail fades like the rest.
    this.trails.scene = preview ? { now: end, head: null, only } : { now: seconds, head, only };
    if (this.map) {
      if (this.following) {
        const view = this.camera.viewAt(preview ? end : seconds);
        this.map.jumpTo({ center: unproject(view.x, view.y), zoom: view.zoom });
      }
      this.map.triggerRepaint();
    }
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
