import { useSyncExternalStore } from "react";

const never = () => () => {};

/** The browser's language, or English while the page is rendered on the server. */
export const useLocale = () => useSyncExternalStore(never, () => navigator.language, () => "en-GB");

export const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
