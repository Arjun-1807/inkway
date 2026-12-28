import type { Map as MapLibreMap } from "maplibre-gl";
import { Camera, CLOSING_SECONDS, type Viewport } from "./camera";
import { unproject } from "./geo";
import { FIRST_LABEL, MAP_STYLE } from "./map-style";
import type { Model } from "./model";
import type { TrailLayer } from "./trails";

const CAPTURE_TIMEOUT_MS = 8000;

/** What the controls need to know about the moment on screen. */
export interface PlaybackFrame {
  seconds: number;
  progress: number;
  date: Date;
  playing: boolean;
  following: boolean;
  ended: boolean;
}

export interface PlaybackOptions<F> {
  container: HTMLElement;
  interactive: boolean;
  /** Draw for capture(): the same size on every screen, with no fades to wait for. */
  recording?: boolean;
  padding: () => Viewport["padding"];
  onFrame: (frame: F) => void;
  onError: (message: string) => void;
}

/**
 * The map and its controls: play, pause, seek and follow. What gets drawn is up to the subclass.
 * Knows nothing about React; it reports through `onFrame`.
 */
export abstract class Playback<F extends PlaybackFrame = PlaybackFrame> {
  /** Whose dates and pace the timeline shows. */
  abstract model: Model;
  protected abstract readonly trails: TrailLayer;
  protected abstract camera: Camera;
  protected map: MapLibreMap | null = null;
  protected seconds = 0;
  protected playing = false;
  protected following = true;
  private speed = 1;
  private loop = false;
  private lastTick = 0;
  private raf = 0;
  private destroyed = false;
  private resizer: ResizeObserver | null = null;

  constructor(protected readonly options: PlaybackOptions<F>) {}

  /** Show the current moment on the map and report it. */
  protected abstract draw(): void;
  abstract setRange(from: number, to: number): void;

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

  protected moveTo(seconds: number): void {
    if (!this.map) return;
    if (this.following) {
      const view = this.camera.viewAt(seconds);
      this.map.jumpTo({ center: unproject(view.x, view.y), zoom: view.zoom });
    }
    this.map.triggerRepaint();
  }
}
