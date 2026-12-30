import { expect, it } from "vitest";
import { HERO } from "./lettering";

const { box, end, strokes, weight } = HERO;

it("keeps every stroke of the hero name, round ends included, inside its box", () => {
  for (const { d } of strokes) {
    let [x, y] = [0, 0];
    for (const [, command, rest] of d.matchAll(/([A-Z])([^A-Z]*)/g)) {
      const n = rest.split(" ").map(Number);
      const points = command === "H" ? [[n[0], y]] : command === "V" ? [[x, n[0]]] : n.flatMap((v, i) => (i % 2 ? [[n[i - 1], v]] : []));
      for ([x, y] of points) {
        expect(x - weight / 2).toBeGreaterThanOrEqual(box.x);
        expect(x + weight / 2).toBeLessThanOrEqual(box.x + box.width);
        expect(y - weight / 2).toBeGreaterThanOrEqual(box.y);
        expect(y + weight / 2).toBeLessThanOrEqual(box.y + box.height);
      }
    }
  }
});

it("lands the dot on the end of the last stroke, once it's drawn", () => {
  const last = strokes[strokes.length - 1];
  const [x, y] = last.d.split(/[ A-Z]/).slice(-2).map(Number);
  expect(Math.hypot(end.x - x, end.y - y)).toBeLessThan(46);
  expect(end.at).toBeGreaterThan(Math.max(...strokes.map((s) => s.at)));
});
