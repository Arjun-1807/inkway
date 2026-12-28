import { describe, expect, it } from "vitest";
import { measure, script } from "./ink";
import { HERO } from "./lettering";

describe("measure", () => {
  it("follows lines and curves from end to end", () => {
    const line = measure("M0 0L30 40L30 140");
    expect(line.length).toBe(150);
    expect(line.at(25)).toEqual([15, 20]);
    expect(line.at(Infinity)).toEqual([30, 140]);
    // A quarter circle of radius 100, near enough
    expect(measure("M0 100C0 44.8 44.8 0 100 0").length).toBeCloseTo(157, 0);
  });
});

describe("the hero name", () => {
  const { duration, at } = script(HERO.strokes);
  const frames = Array.from({ length: 401 }, (_, i) => at((duration * i) / 400));

  it("starts blank, finishes complete and never rubs anything out", () => {
    expect(frames[0].drawn.every((d) => d === 0)).toBe(true);
    expect(frames[400].drawn.every((d) => d === 1)).toBe(true);
    expect([frames[0].opacity, frames[400].opacity]).toEqual([0, 0]);
    for (let i = 1; i < frames.length; i++) {
      frames[i].drawn.forEach((d, s) => expect(d).toBeGreaterThanOrEqual(frames[i - 1].drawn[s]));
    }
  });

  it("moves the pin without jumps", () => {
    const fine = Array.from({ length: Math.ceil(duration) }, (_, ms) => at(ms));
    const jumps = fine.slice(1).map((p, i) => Math.hypot(p.x - fine[i].x, p.y - fine[i].y));
    expect(Math.max(...jumps)).toBeLessThan(25);
  });

  it("keeps the pin on the stroke being drawn", () => {
    for (const { x, y, drawn } of frames) {
      const s = drawn.findIndex((d) => d > 0 && d < 1);
      if (s < 0) continue;
      const path = measure(HERO.strokes[s]);
      const [px, py] = path.at(drawn[s] * path.length);
      expect(Math.hypot(x - px, y - py)).toBeLessThan(0.01);
    }
  });
});
