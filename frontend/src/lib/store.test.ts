import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Replay } from "@/replay/types";

const DAY = 86_400_000;
const replay = { version: 1 } as Replay;

/** A fresh copy of the module remembers nothing, like a page that was just opened. */
async function openPage() {
  vi.resetModules();
  return import("./store");
}

beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: 0 }));
afterEach(async () => {
  await (await openPage()).deleteReplay();
  vi.useRealTimers();
});

it("keeps a map for a week, however often it's opened", async () => {
  await (await openPage()).saveReplay(replay);
  vi.setSystemTime(6 * DAY);
  expect(await (await openPage()).loadReplay()).toEqual(replay);
  vi.setSystemTime(7 * DAY);
  expect(await (await openPage()).loadReplay()).toBeNull();
});

it("deletes an expired map instead of just hiding it", async () => {
  await (await openPage()).saveReplay(replay);
  vi.setSystemTime(7 * DAY);
  await (await openPage()).loadReplay();
  vi.setSystemTime(0);
  expect(await (await openPage()).loadReplay()).toBeNull();
});

it("says whether a map was really deleted", async () => {
  const page = await openPage();
  await page.saveReplay(replay);
  expect(await page.deleteReplay()).toBe(true);
  expect(await (await openPage()).loadReplay()).toBeNull();
  vi.stubGlobal("indexedDB", undefined);
  expect(await page.deleteReplay()).toBe(false);
  vi.unstubAllGlobals();
});

it("expires a map in a tab that stayed open", async () => {
  const page = await openPage();
  await page.saveReplay(replay);
  vi.setSystemTime(7 * DAY);
  expect(await page.loadReplay()).toBeNull();
});
