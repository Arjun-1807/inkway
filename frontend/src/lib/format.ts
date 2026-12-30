import type { Replay } from "@/replay/types";
import type { Whereabouts } from "@/replay/model";

const MILES_REGIONS = new Set(["US", "GB", "LR", "MM"]);

export function usesMiles(locale: string): boolean {
  try {
    return MILES_REGIONS.has(new Intl.Locale(locale).maximize().region ?? "");
  } catch {
    return false;
  }
}

export type Unit = "km" | "mi";

export function distance(km: number, locale: string, unit: Unit): { value: string; unit: Unit } {
  const miles = unit === "mi";
  const amount = miles ? km * 0.621371 : km;
  const digits = amount > 0 && amount < 10 ? 1 : 0;
  return {
    value: amount.toLocaleString(locale, { maximumFractionDigits: digits }),
    unit,
  };
}

export function countryName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function placeName({ city, inside }: Whereabouts): string {
  if (!city) return "Off the map";
  return inside ? city.name : `Near ${city.name}`;
}

/** Dates here are already shifted to local time, so they are always read as UTC. */
export const formatDate = (date: Date, locale: string, options: Intl.DateTimeFormatOptions) =>
  date.toLocaleDateString(locale, { timeZone: "UTC", ...options });

/** "6 January", for something that happens where the visitor is. */
export const localDay = (seconds: number, locale: string) =>
  formatDate(new Date(seconds * 1000), locale, { timeZone: undefined, day: "numeric", month: "long" });

/** The dates a map runs over. */
export function covered({ start, end }: Replay, locale: string): string {
  const day = (t: number) => formatDate(new Date(t * 1000), locale, { dateStyle: "medium" });
  return `${day(start)} to ${day(start + end)}`;
}

/** "Ana", "Ana and Ben", "Ana, Ben and Cy". */
export function listNames(names: string[]): string {
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export interface Range {
  label: string;
  from: number;
  to: number;
}

/** A year with less than this recorded isn't worth its own replay. */
const MIN_YEAR_DAYS = 14;

/** Stretches of time worth offering. The first one is the default. */
export function ranges(replay: Replay): Range[] {
  const all: Range = { label: "Everything", from: 0, to: replay.end };
  const offset = (replay.zones[0]?.[1] ?? 0) * 60;
  const yearStart = (year: number) => Date.UTC(year, 0, 1) / 1000 - offset - replay.start;
  const yearOf = (t: number) => new Date((replay.start + t + offset) * 1000).getUTCFullYear();

  const years: Range[] = [];
  for (let year = yearOf(replay.end); year >= yearOf(0); year--) {
    const from = Math.max(0, yearStart(year));
    const to = Math.min(replay.end, yearStart(year + 1) - 1);
    const recorded = to - from >= MIN_YEAR_DAYS * 86400 && replay.points.some(([t]) => t >= from && t <= to);
    if (recorded) years.push({ label: String(year), from, to });
  }
  if (years.length < 2) return [all];
  const year = 366 * 86400;
  if (replay.end <= year * 1.1) return [all, ...years];
  return [{ label: "Last 12 months", from: replay.end - year, to: replay.end }, ...years, all];
}
