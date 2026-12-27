import { useSyncExternalStore } from "react";
import { usesMiles, type Unit } from "@/lib/format";
import { useLocale } from "./useLocale";

const KEY = "timeline-unit";
const listeners = new Set<() => void>();
/** Holds the choice when storage is blocked. */
let chosen: Unit | null = null;

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

function read(): Unit | null {
  if (chosen) return chosen;
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "km" || saved === "mi" ? saved : null;
  } catch {
    return null;
  }
}

function choose(unit: Unit): void {
  chosen = unit;
  try {
    localStorage.setItem(KEY, unit);
  } catch {
    // It still applies until the page closes.
  }
  listeners.forEach((notify) => notify());
}

/** Kilometres or miles: whatever was picked last, or what's usual where the visitor is. */
export function useUnit(): [Unit, (unit: Unit) => void] {
  const locale = useLocale();
  const picked = useSyncExternalStore(subscribe, read, () => null);
  return [picked ?? (usesMiles(locale) ? "mi" : "km"), choose];
}
