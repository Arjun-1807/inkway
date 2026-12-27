/** Mirrors backend/app/schemas.py. Times are whole seconds since `start`. */
export type PlaceKind = "home" | "work" | null;

export interface City {
  name: string;
  country: string;
  lat: number;
  lng: number;
}

export interface Replay {
  version: 1;
  source: "android" | "ios" | "takeout";
  /** Epoch seconds. */
  start: number;
  /** Seconds since start. */
  end: number;
  modes: string[];
  /** time, lat, lng, mode used to get here (-1: not travelling) */
  points: [number, number, number, number][];
  /** start, end, mode, km */
  trips: [number, number, number, number][];
  /** start, end, index into places */
  stays: [number, number, number][];
  /** lat, lng, city (-1: none), kind */
  places: [number, number, number, PlaceKind][];
  cities: City[];
  /** from time, city (-1: none), inside the city */
  whereabouts: [number, number, boolean][];
  /** from time, UTC offset in minutes */
  zones: [number, number][];
  /** from time, lat, lng */
  bases: [number, number, number][];
}
