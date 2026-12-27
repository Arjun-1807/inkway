import { BRAND } from "@/lib/brand";
import { countryName, distance, formatDate, placeName, type Unit } from "@/lib/format";
import { Gif } from "@/lib/gif";
import { totalsFor, type Model } from "./model";
import { MODES } from "./modes";
import { Player, type Frame } from "./player";
import type { Replay } from "./types";

/** 4:5, which most apps show without cropping. */
export const GIF_WIDTH = 480;
export const GIF_HEIGHT = 600;
const FRAME_MS = 100;
/** Longer replays play faster, or the file gets too big to send. */
const MAX_FRAMES = 160;
const LAST_FRAME_MS = 3000;

/** Playback seconds to photograph, always from the very start to the very end. */
export function gifMoments(duration: number): number[] {
  const count = Math.max(2, Math.min(MAX_FRAMES, Math.ceil((duration * 1000) / FRAME_MS)));
  return Array.from({ length: count }, (_, i) => (duration * i) / (count - 1));
}

interface Options {
  /** On the page and GIF_WIDTH by GIF_HEIGHT, because the map has to be drawn somewhere. */
  container: HTMLElement;
  replay: Replay;
  range: [number, number];
  locale: string;
  unit: Unit;
  /** One way of travelling, or null for all. */
  only: number | null;
  signal: AbortSignal;
  onProgress: (fraction: number) => void;
}

/** Play a whole range on a map of its own and record it. Everything happens in this browser. */
export async function recordGif({ container, replay, range, locale, unit, only, signal, onProgress }: Options): Promise<Blob> {
  let frame: Frame | null = null;
  let problem: string | null = null;
  const player = new Player({
    container,
    replay,
    range,
    interactive: false,
    recording: true,
    padding: () => ({ top: 110, right: 24, bottom: 80, left: 24 }),
    onFrame: (f) => (frame = f),
    onError: (message) => (problem = message),
  });
  try {
    await player.start();
    if (problem) throw new Error(problem);
    player.setOnly(only);
    const canvas = document.createElement("canvas");
    canvas.width = GIF_WIDTH;
    canvas.height = GIF_HEIGHT;
    const ink = canvas.getContext("2d", { willReadFrequently: true })!;
    const font = getComputedStyle(document.body).fontFamily;
    const gif = new Gif(GIF_WIDTH, GIF_HEIGHT);
    const moments = gifMoments(player.duration);
    for (const [i, seconds] of moments.entries()) {
      await player.capture(seconds, signal, (map) => ink.drawImage(map, 0, 0, GIF_WIDTH, GIF_HEIGHT));
      drawLabels(ink, font, player.model, frame!, locale, unit);
      const last = i === moments.length - 1;
      gif.add(ink.getImageData(0, 0, GIF_WIDTH, GIF_HEIGHT).data, last ? LAST_FRAME_MS : FRAME_MS);
      onProgress((i + 1) / moments.length);
    }
    return gif.finish();
  } finally {
    player.destroy();
  }
}

/** The sign, date and distance from the replay screen, painted onto the picture. */
function drawLabels(ink: CanvasRenderingContext2D, font: string, model: Model, frame: Frame, locale: string, unit: Unit): void {
  const { ended, stats, date, destination, where, only } = frame;
  const place = destination ?? where;
  const totals = totalsFor(stats, only);
  const total = distance(totals.km, locale, unit);
  const mode = only === null ? "" : MODES[only].label;
  const km = `${total.value} ${total.unit}`;
  const day = (d: Date) => formatDate(d, locale, { day: "numeric", month: "short", year: "numeric" });
  const month = (t: number) => formatDate(model.localDate(t), locale, { month: "short", year: "numeric" });
  const [first, last] = [month(model.from), month(model.to)];

  const heading = ended ? km : destination ? `Flying to ${placeName(place)}` : placeName(place);
  const dates = first === last ? first : `${first} to ${last}`;
  const detail = ended
    ? mode ? `${mode}, ${dates}` : dates
    : place.city ? countryName(place.city.country, locale) : "";

  const widest = GIF_WIDTH - 80;
  ink.textBaseline = "alphabetic";
  ink.textAlign = "left";
  ink.font = `700 28px ${font}`;
  const headingWidth = ink.measureText(heading).width;
  ink.font = `400 17px ${font}`;
  const width = Math.min(widest, Math.max(headingWidth, ink.measureText(detail).width)) + 40;
  const height = detail ? 82 : 60;
  plate(ink, 16, 16, width, height, 12, "#0a6b4e");
  ink.strokeStyle = "#f6faf5";
  ink.lineWidth = 2;
  ink.beginPath();
  ink.roundRect(21, 21, width - 10, height - 10, 8);
  ink.stroke();
  ink.fillStyle = "#f6faf5";
  ink.font = `700 28px ${font}`;
  ink.fillText(heading, 36, 54, widest);
  ink.font = `400 17px ${font}`;
  ink.fillText(detail, 36, 80, widest);

  plate(ink, 0, GIF_HEIGHT - 62, GIF_WIDTH, 62, 0, "rgb(12 20 48 / 0.85)");
  ink.fillStyle = "#edf1fb";
  ink.font = `700 20px ${font}`;
  ink.fillText(ended ? `${totals.trips.toLocaleString(locale)} trips` : day(date), 16, GIF_HEIGHT - 32);
  ink.textAlign = "right";
  ink.fillText(ended ? (mode ? "" : `${stats.places.toLocaleString(locale)} places`) : `${mode} ${km}`.trim(), GIF_WIDTH - 16, GIF_HEIGHT - 32);
  // The map's licence asks for this wherever the map goes.
  ink.textAlign = "center";
  ink.fillStyle = "#a3b0d9";
  ink.font = `400 11px ${font}`;
  ink.fillText(`Made with ${BRAND}  •  OpenFreeMap © OpenMapTiles Data from OpenStreetMap`, GIF_WIDTH / 2, GIF_HEIGHT - 9);
}

function plate(ink: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  ink.fillStyle = fill;
  ink.beginPath();
  ink.roundRect(x, y, w, h, r);
  ink.fill();
}
