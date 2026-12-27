/**
 * What the phone on the landing page does, as plain data: which screen shows, what gets
 * tapped, and which written step that belongs to. The steps are the instructions themselves,
 * so the animation can't drift away from them.
 */

export type PlatformId = "android" | "iphone";

export interface Frame {
  /** Index into the platform's steps. */
  step: number;
  screen: string;
  /** The control about to be tapped, or being tapped when `pressed`. */
  target?: string;
  pressed: boolean;
  /** How far the screen has scrolled, in its own units. */
  scroll: number;
  /** How long to hold before moving on. */
  ms: number;
}

export interface Platform {
  id: PlatformId;
  label: string;
  steps: string[];
  frames: Frame[];
}

const LOOK_MS = 1050;
const PRESS_MS = 550;

const look = (step: number, screen: string, ms = LOOK_MS): Frame => ({ step, screen, pressed: false, scroll: 0, ms });

/** Show a screen long enough to read, then tap something on it. */
const tap = (step: number, screen: string, target: string, scroll = 0): Frame[] => {
  const frame = { ...look(step, screen), target, scroll };
  return [frame, { ...frame, pressed: true, ms: PRESS_MS }];
};

export const PLATFORMS: Platform[] = [
  {
    id: "android",
    label: "Android",
    steps: [
      "Open your phone’s Settings, then Location.",
      "Tap Location services, then Timeline.",
      "Tap Export Timeline data and save the file.",
      "Upload Timeline.json here, from your phone or a computer.",
    ],
    frames: [
      ...tap(0, "home", "settings"),
      look(0, "settings", 800),
      ...tap(0, "settings", "location", 690),
      ...tap(1, "location", "services"),
      ...tap(1, "services", "timeline"),
      ...tap(2, "timeline", "export"),
      ...tap(2, "confirm", "continue"),
      ...tap(2, "picker", "save"),
      look(2, "saved", 1700),
      ...tap(3, "site", "choose"),
      ...tap(3, "browse", "file"),
      look(3, "drawing", 3200),
    ],
  },
  {
    id: "iphone",
    label: "iPhone",
    steps: [
      "Open Google Maps and tap your profile picture.",
      "Tap Your Timeline, then the three dots at the top.",
      "Tap Location and privacy settings, then Export Timeline data.",
      "Save location-history.json and upload it here.",
    ],
    frames: [
      ...tap(0, "home", "maps"),
      ...tap(0, "maps", "profile"),
      ...tap(1, "account", "timeline"),
      ...tap(1, "timeline", "more"),
      ...tap(2, "menu", "privacy"),
      ...tap(2, "privacy", "export"),
      ...tap(3, "share", "files"),
      ...tap(3, "save", "save"),
      ...tap(3, "site", "choose"),
      ...tap(3, "browse", "file"),
      ...tap(3, "browse", "open"),
      look(3, "drawing", 3200),
    ],
  },
];

export const platformOf = (id: PlatformId): Platform => PLATFORMS.find((p) => p.id === id)!;

export interface GuideState {
  platform: PlatformId;
  index: number;
  /** Goes up whenever the phone jumps instead of moving on, so it cuts rather than rewinding. */
  run: number;
  /** null until the visitor chooses: then it plays unless they prefer reduced motion. */
  playing: boolean | null;
}

export type GuideAction =
  | { type: "tick" }
  | { type: "platform"; id: PlatformId }
  | { type: "step"; step: number; playing: boolean }
  | { type: "play"; playing: boolean };

export const START: GuideState = { platform: "android", index: 0, run: 0, playing: null };

export function guide(state: GuideState, action: GuideAction): GuideState {
  const { frames } = platformOf(state.platform);
  switch (action.type) {
    case "tick":
      return state.index + 1 < frames.length
        ? { ...state, index: state.index + 1 }
        : { ...state, index: 0, run: state.run + 1 };
    case "platform":
      return action.id === state.platform ? state : { ...state, platform: action.id, index: 0, run: state.run + 1 };
    case "step": {
      // A still picture should show where to tap.
      const index = frames.findIndex((f) => f.step === action.step && (action.playing || f.pressed));
      return { ...state, index, run: state.run + 1 };
    }
    case "play":
      return { ...state, playing: action.playing };
  }
}

export interface Layer {
  screen: string;
  state: "behind" | "current" | "ahead";
  frame: Frame;
}

/** Enough to see through any sheets on top of the screen beneath. */
const KEEP_BEHIND = 3;

/** The screens to have on the phone at one moment, bottom first, plus the next one ready to enter. */
export function layersAt(frames: Frame[], index: number): Layer[] {
  const order = [...new Set(frames.map((f) => f.screen))];
  const now = order.indexOf(frames[index].screen);
  return order.slice(Math.max(0, now - KEEP_BEHIND), now + 2).map((screen) => {
    const position = order.indexOf(screen);
    const state = position < now ? "behind" : position === now ? "current" : "ahead";
    // Screens left behind keep the scroll position they had.
    const seen = frames.slice(0, index + 1).findLast((f) => f.screen === screen);
    return { screen, state, frame: seen ?? frames.find((f) => f.screen === screen)! };
  });
}
