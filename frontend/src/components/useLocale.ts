import { useSyncExternalStore } from "react";

const never = () => () => {};

/** The browser's language, or English while the page is rendered on the server. */
export const useLocale = () => useSyncExternalStore(never, () => navigator.language, () => "en-GB");

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

export const prefersReducedMotion = () => matchMedia(REDUCED_MOTION).matches;

const onMotionChange = (notify: () => void) => {
  const query = matchMedia(REDUCED_MOTION);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

/** Keeps up if the setting changes while the page is open. */
export const useReducedMotion = () => useSyncExternalStore(onMotionChange, prefersReducedMotion, () => false);
