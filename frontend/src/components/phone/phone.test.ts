import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MomentContext } from "./kit";
import { DEVICES } from "./Phone";
import { BRAND } from "@/lib/brand";
import { guide, layersAt, platformOf, PLATFORMS, START, type Frame, type PlatformId } from "./script";

const draw = (id: PlatformId, { screen, target, pressed, scroll }: Frame) =>
  renderToStaticMarkup(
    createElement(MomentContext, { value: { target, pressed, scroll, current: true } }, createElement(DEVICES[id].screens[screen].Body)),
  );

describe.each(PLATFORMS)("$label", ({ id, steps, frames }) => {
  it("goes through every written step in order", () => {
    const shown = frames.map((f) => f.step);
    expect(shown).toEqual([...shown].sort((a, b) => a - b));
    expect(new Set(shown).size).toBe(steps.length);
  });

  it("shows each screen once, so nothing slides backwards", () => {
    const visits = frames.map((f) => f.screen).filter((screen, i, all) => screen !== all[i - 1]);
    expect(new Set(visits).size).toBe(visits.length);
  });

  it("lands every tap on something that can be seen", () => {
    for (const frame of frames.filter((f) => f.pressed)) {
      const touches = [...draw(id, frame).matchAll(/data-touch="" cx="([\d.]+)" cy="([\d.]+)"/g)];
      expect(touches, `${frame.screen}: ${frame.target}`).toHaveLength(1);
      const [x, y] = touches[0].slice(1).map(Number);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(DEVICES[id].width);
      expect(y - frame.scroll).toBeGreaterThan(50);
      expect(y - frame.scroll).toBeLessThan(DEVICES[id].height - 50);
    }
  });
});

it.each<[PlatformId, string[][]]>([
  ["android", [["Settings", "Location"], ["Location services", "Timeline"], ["Export Timeline data"], ["Timeline.json"]]],
  [
    "iphone",
    [["Google Maps"], ["Your Timeline"], ["Location and privacy settings", "Export Timeline data"], ["location-history.json"]],
  ],
])("uses the same names on the %s screens as in the steps", (id, names) => {
  const { steps, frames } = platformOf(id);
  names.forEach((expected, step) => {
    const screens = frames.filter((f) => f.step === step).map((f) => draw(id, f)).join("");
    for (const name of expected) {
      expect(steps[step]).toContain(name);
      expect(screens).toContain(`>${name}</text>`);
    }
  });
});

it.each<PlatformId>(["android", "iphone"])("shows this site under its own name on the %s", (id) => {
  const frame = platformOf(id).frames.find((f) => f.screen === "site")!;
  expect(draw(id, frame)).toContain(`>${BRAND}</text>`);
});

describe("guide", () => {
  const { frames } = platformOf("android");

  it("starts on Android, and starts over on another phone", () => {
    expect(START).toMatchObject({ platform: "android", index: 0 });
    expect(guide({ ...START, index: 5 }, { type: "platform", id: "iphone" })).toMatchObject({ platform: "iphone", index: 0 });
  });

  it("loops with a cut", () => {
    expect(guide(START, { type: "tick" })).toMatchObject({ index: 1, run: 0 });
    expect(guide({ ...START, index: frames.length - 1 }, { type: "tick" })).toMatchObject({ index: 0, run: 1 });
  });

  it("jumps to a step, showing where to tap if paused", () => {
    const playing = guide(START, { type: "step", step: 2, playing: true });
    expect(frames[playing.index]).toMatchObject({ step: 2, screen: "timeline", pressed: false });
    const paused = guide(START, { type: "step", step: 2, playing: false });
    expect(frames[paused.index]).toMatchObject({ step: 2, screen: "timeline", pressed: true });
  });
});

it("has the next screen waiting, and keeps the scroll of the last one", () => {
  const { frames } = platformOf("android");
  const layers = layersAt(frames, frames.findIndex((f) => f.screen === "location"));
  expect(layers.map((l) => [l.screen, l.state])).toEqual([
    ["home", "behind"],
    ["settings", "behind"],
    ["location", "current"],
    ["services", "ahead"],
  ]);
  expect(layers[1].frame.scroll).toBeGreaterThan(0);
});
