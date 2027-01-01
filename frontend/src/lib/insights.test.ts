import { expect, it } from "vitest";
import { withoutHash } from "./insights";

it("never reports a room's key", () => {
  const event = { type: "pageview", url: "https://example.com/room#abc123.secret-key" };
  expect(withoutHash(event)).toEqual({ type: "pageview", url: "https://example.com/room" });
});

it("leaves an address without a # alone", () => {
  expect(withoutHash({ url: "https://example.com/map?sample" }).url).toBe("https://example.com/map?sample");
});
