import { expect, it } from "vitest";
import { Gif } from "./gif";

const SIZE = 64;
const noise = () => {
  const rgba = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let i = 0; i < rgba.length; i++) rgba[i] = i % 4 === 3 ? 255 : (i * 7919) % 251;
  return rgba;
};
const sizeOf = (frames: Uint8ClampedArray[]) => {
  const gif = new Gif(SIZE, SIZE);
  for (const f of frames) gif.add(f, 100);
  return gif.finish().size;
};

it("writes a GIF of the right size", async () => {
  const gif = new Gif(SIZE, SIZE);
  gif.add(noise(), 100);
  const bytes = new Uint8Array(await gif.finish().arrayBuffer());
  expect(String.fromCharCode(...bytes.slice(0, 6))).toBe("GIF89a");
  expect([bytes[6], bytes[8]]).toEqual([SIZE, SIZE]);
});

it("spends almost nothing on a frame where little changed", () => {
  const next = noise();
  next.set([255, 0, 0, 255], 400);
  const one = sizeOf([noise()]);
  expect(sizeOf([noise(), noise()]) - one).toBeLessThan(one / 10);
  expect(sizeOf([noise(), next]) - one).toBeLessThan(one / 10);
});
