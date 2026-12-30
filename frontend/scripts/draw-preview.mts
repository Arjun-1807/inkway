/**
 * Draws src/app/opengraph-image.png, the picture that chat apps and social sites show for a link:
 * the sample year around Lisbon, on the site's own map. Only needed again if the look changes.
 * Bricolage Grotesque is on Google Fonts under the SIL Open Font License:
 *
 *     node scripts/draw-preview.mts BricolageGrotesque.ttf   (Node 22.18 or newer)
 */
import { readFileSync } from "node:fs";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import sharp from "sharp";
import { HERO } from "../src/lib/lettering.ts";
import { FLIGHT, MODES, STILL } from "../src/replay/modes.ts";
import type { Replay } from "../src/replay/types.ts";

const fontfile = process.argv[2];
const root = new URL("..", import.meta.url).pathname;
const replay: Replay = JSON.parse(readFileSync(`${root}public/sample.json`, "utf8"));

const WIDTH = 1200;
const HEIGHT = 630;
/** Drawn larger, then shrunk, for smooth thin lines. */
const SCALE = 2;
const TILES = "https://tiles.openfreemap.org";
const TILE_ZOOM = 11;
/** What sits at `FOCUS` on the picture, and pixels per world width. */
const CENTER = { lat: 38.735, lng: -9.165 };
const FOCUS = { x: 835, y: 300 };
const WORLD = 512 * 2 ** 11.35;

/** A little lighter than on the site, so the coast shows in a thumbnail. */
const LAND = "#1c284c";
const WATER = "#0c1430";
const GREEN = "#1d2e57";
const ROAD = "#33437a";

const world = (lat: number, lng: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: lng / 360 + 0.5, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) };
};
const middle = world(CENTER.lat, CENTER.lng);
const toPicture = ({ x, y }: { x: number; y: number }) => ({
  x: (x - middle.x) * WORLD + FOCUS.x,
  y: (y - middle.y) * WORLD + FOCUS.y,
});
const n = (v: number) => v.toFixed(1);

async function drawMap(): Promise<string> {
  const { tiles } = await (await fetch(`${TILES}/planet`)).json();
  const count = 2 ** TILE_ZOOM;
  const tileAt = (px: number, py: number) => ({
    x: Math.floor(((px - FOCUS.x) / WORLD + middle.x) * count),
    y: Math.floor(((py - FOCUS.y) / WORLD + middle.y) * count),
  });
  const [first, last] = [tileAt(0, 0), tileAt(WIDTH, HEIGHT)];
  const layers = { green: "", water: "", roads: "" };
  for (let tx = first.x; tx <= last.x; tx++) {
    for (let ty = first.y; ty <= last.y; ty++) {
      const url = tiles[0].replace("{z}", TILE_ZOOM).replace("{x}", tx).replace("{y}", ty);
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      const tile = new VectorTile(new PbfReader(new Uint8Array(await response.arrayBuffer())));
      const trace = (layer: string, keep: (p: Record<string, unknown>) => boolean, close: boolean) => {
        const source = tile.layers[layer];
        let d = "";
        for (let i = 0; i < (source?.length ?? 0); i++) {
          const feature = source.feature(i);
          if (!keep(feature.properties)) continue;
          for (const ring of feature.loadGeometry()) {
            d += ring.map((p, k) => {
              const at = toPicture({ x: (tx + p.x / source.extent) / count, y: (ty + p.y / source.extent) / count });
              return `${k ? "L" : "M"}${n(at.x)} ${n(at.y)}`;
            }).join("") + (close ? "Z" : "");
          }
        }
        return d;
      };
      layers.green += trace("landcover", (p) => p.class === "wood" || p.class === "grass", true);
      layers.water += trace("water", (p) => p.brunnel !== "tunnel", true);
      layers.roads += trace("transportation", (p) => ["motorway", "trunk", "primary"].includes(p.class as string), false);
    }
  }
  // A hairline in the same colour hides the seams between tiles.
  return `<rect width="${WIDTH}" height="${HEIGHT}" fill="${LAND}"/>
    <path d="${layers.green}" fill="${GREEN}" fill-opacity="0.7"/>
    <path d="${layers.water}" fill="${WATER}" stroke="${WATER}" stroke-width="0.6"/>
    <path d="${layers.roads}" fill="none" stroke="${ROAD}" stroke-width="1"/>`;
}

function drawRoutes(): string {
  const byMode = MODES.map(() => "");
  const { points } = replay;
  for (let i = 1; i < points.length; i++) {
    const mode = points[i][3];
    if (mode === STILL || mode === FLIGHT) continue;
    const a = toPicture(world(points[i - 1][1], points[i - 1][2]));
    const b = toPicture(world(points[i][1], points[i][2]));
    if (Math.max(a.x, b.x) < -50 || Math.min(a.x, b.x) > WIDTH + 50 || Math.max(a.y, b.y) < -50 || Math.min(a.y, b.y) > HEIGHT + 50) continue;
    byMode[mode] += `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`;
  }
  const lines = MODES.map(({ color }, i) => byMode[i] && `<path d="${byMode[i]}" stroke="${color}"/>`).join("");
  const [, lat, lng] = points[0];
  const home = toPicture(world(lat, lng));
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <g stroke-width="7" opacity="0.5" filter="url(#glow)">${lines}</g>
    <g stroke-width="2.6" opacity="0.95">${lines}</g>
  </g>
  <circle cx="${n(home.x)}" cy="${n(home.y)}" r="24" fill="#ffc53d" opacity="0.75" filter="url(#glow)"/>
  <circle cx="${n(home.x)}" cy="${n(home.y)}" r="10.5" fill="#fff" stroke="#ffc53d" stroke-width="4"/>`;
}

function drawName(x: number, y: number, width: number): string {
  const { box, end, strokes, weight } = HERO;
  const scale = width / box.width;
  return `<g transform="translate(${x} ${y}) scale(${scale}) translate(${-box.x} ${-box.y})">
    <path d="${strokes.map((s) => s.d).join("")}" fill="none" stroke="#edf1fb" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="${end.x}" cy="${end.y}" r="46" fill="#ffc53d"/>
  </g>`;
}

/** Text as a picture. `y` is the top of its ink, and `size` is in pixels of the finished image. */
async function write(text: string, size: number, color: string, weight: string, x: number, y: number) {
  const input = await sharp({
    text: { text: `<span foreground="${color}">${text}</span>`, font: `Bricolage Grotesque ${weight} ${size}`, fontfile, rgba: true, dpi: 72 * SCALE },
  }).trim().png().toBuffer();
  return { input, left: Math.round(x * SCALE), top: Math.round(y * SCALE) };
}

const SIGN = { x: 64, y: 330, width: 456, height: 204 };
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH * SCALE}" height="${HEIGHT * SCALE}">
  <defs>
    <filter id="glow" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="6"/></filter>
    <linearGradient id="shade"><stop offset="0" stop-color="${WATER}"/><stop offset="0.34" stop-color="${WATER}" stop-opacity="0.92"/><stop offset="0.6" stop-color="${WATER}" stop-opacity="0"/></linearGradient>
  </defs>
  ${await drawMap()}
  ${drawRoutes()}
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#shade)"/>
  ${drawName(SIGN.x, 96, 456)}
  <rect x="${SIGN.x}" y="${SIGN.y}" width="${SIGN.width}" height="${SIGN.height}" rx="22" fill="#0a6b4e"/>
  <rect x="${SIGN.x + 9}" y="${SIGN.y + 9}" width="${SIGN.width - 18}" height="${SIGN.height - 18}" rx="15" fill="none" stroke="#f6faf5" stroke-width="3"/>
</svg>`;

const picture = await sharp(Buffer.from(svg), { unlimited: true })
  .composite([
    await write("See your year", 58, "#f6faf5", "Bold", SIGN.x + 42, SIGN.y + 52),
    await write("on a map", 58, "#f6faf5", "Bold", SIGN.x + 42, SIGN.y + 119),
    await write("OpenFreeMap © OpenMapTiles, data from OpenStreetMap", 13, "#a3b0d9", "Regular", SIGN.x, 584),
  ])
  .png()
  .toBuffer();
await sharp(picture).resize(WIDTH, HEIGHT, { kernel: "lanczos3" }).png({ compressionLevel: 9, palette: true, quality: 92, effort: 10 }).toFile(`${root}src/app/opengraph-image.png`);
