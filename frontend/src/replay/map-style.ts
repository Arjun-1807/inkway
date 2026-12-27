import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl";

/** Where map tiles and lettering come from. The security policy in proxy.ts allows it. */
export const TILES = "https://tiles.openfreemap.org";

/**
 * A quiet night map, drawn from OpenFreeMap's OpenStreetMap tiles. No API key needed.
 * Kept to one hue so the only colour on screen is where someone went.
 */
const LAND = "#17213f";
const WATER = "#0c1430";
const GREEN = "#18264a";
const ROAD = "#25325a";
const ROAD_MAJOR = "#2f3e6c";
const BORDER = "#44558a";
const LABEL = "#8d9cca";
const HALO = "#111a38";

const name: ExpressionSpecification = ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]];

const byZoom = (...stops: number[]): ExpressionSpecification =>
  ["interpolate", ["exponential", 1.4], ["zoom"], ...stops] as unknown as ExpressionSpecification;

const road = (id: string, classes: string[], color: string, minzoom: number, width: ExpressionSpecification): LayerSpecification => ({
  id,
  type: "line",
  source: "osm",
  "source-layer": "transportation",
  minzoom,
  filter: ["match", ["get", "class"], classes, true, false],
  layout: { "line-cap": "round", "line-join": "round" },
  paint: { "line-color": color, "line-width": width },
});

const places = (id: string, classes: string[], minzoom: number, maxzoom: number, size: ExpressionSpecification, bold = false): LayerSpecification => ({
  id,
  type: "symbol",
  source: "osm",
  "source-layer": "place",
  minzoom,
  maxzoom,
  filter: ["match", ["get", "class"], classes, true, false],
  layout: {
    "text-field": name,
    "text-font": [bold ? "Noto Sans Bold" : "Noto Sans Regular"],
    "text-size": size,
    "text-max-width": 8,
    "symbol-sort-key": ["coalesce", ["get", "rank"], 99],
  },
  paint: { "text-color": LABEL, "text-halo-color": HALO, "text-halo-width": 1.2 },
});

/** The trails go beneath this layer, so place names stay readable. */
export const FIRST_LABEL = "place-small";

export const MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "vector",
      url: `${TILES}/planet`,
      attribution:
        '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    },
  },
  glyphs: `${TILES}/fonts/{fontstack}/{range}.pbf`,
  layers: [
    { id: "land", type: "background", paint: { "background-color": LAND } },
    {
      id: "green",
      type: "fill",
      source: "osm",
      "source-layer": "landcover",
      filter: ["match", ["get", "class"], ["wood", "grass"], true, false],
      paint: { "fill-color": GREEN, "fill-opacity": 0.7 },
    },
    {
      id: "water",
      type: "fill",
      source: "osm",
      "source-layer": "water",
      filter: ["!=", ["get", "brunnel"], "tunnel"],
      paint: { "fill-color": WATER },
    },
    {
      id: "waterway",
      type: "line",
      source: "osm",
      "source-layer": "waterway",
      minzoom: 9,
      paint: { "line-color": WATER, "line-width": byZoom(9, 0.6, 14, 2) },
    },
    road("road-small", ["minor", "service"], ROAD, 12.5, byZoom(12.5, 0.4, 16, 5)),
    road("road-medium", ["secondary", "tertiary"], ROAD, 9.5, byZoom(9.5, 0.4, 16, 8)),
    road("rail", ["rail", "transit"], ROAD_MAJOR, 11, byZoom(11, 0.5, 16, 1.5)),
    road("road-large", ["motorway", "trunk", "primary"], ROAD_MAJOR, 6, byZoom(6, 0.4, 10, 1.1, 16, 10)),
    {
      id: "border-state",
      type: "line",
      source: "osm",
      "source-layer": "boundary",
      minzoom: 4,
      filter: ["all", ["==", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1]],
      paint: { "line-color": BORDER, "line-opacity": 0.4, "line-width": 0.6, "line-dasharray": [3, 3] },
    },
    {
      id: "border-country",
      type: "line",
      source: "osm",
      "source-layer": "boundary",
      filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1]],
      paint: { "line-color": BORDER, "line-width": byZoom(2, 0.6, 8, 1.6) },
    },
    places(FIRST_LABEL, ["suburb", "village", "neighbourhood"], 11.5, 16, byZoom(11, 10, 15, 13)),
    places("place-town", ["town"], 9, 16, byZoom(9, 10.5, 14, 15)),
    places("place-city", ["city"], 4, 14, byZoom(4, 11, 10, 17), true),
    places("place-country", ["country"], 0.5, 6.5, byZoom(1, 10, 6, 17), true),
  ],
};
