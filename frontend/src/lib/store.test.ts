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

it("says when a map will expire", async () => {
  vi.setSystemTime(2 * DAY);
  await (await openPage()).saveReplay(replay);
  vi.setSystemTime(5 * DAY);
  const page = await openPage();
  await page.loadReplay();
  expect(page.replayExpiry()).toBe(9 * DAY);
  await page.deleteReplay();
  expect(page.replayExpiry()).toBeNull();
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

it("keeps a pair apart from your own map, and expires it the same way", async () => {
  const pair = [{ name: "A", replay }, { name: "B", replay }] as import("./store").Pair;
  const page = await openPage();
  await page.saveReplay(replay);
  await page.savePair(pair);
  expect(await (await openPage()).loadPair()).toEqual(pair);
  expect(await page.deletePair()).toBe(true);
  expect(await (await openPage()).loadPair()).toBeNull();
  expect(await (await openPage()).loadReplay()).toEqual(replay);
  await page.savePair(pair);
  vi.setSystemTime(7 * DAY);
  expect(await (await openPage()).loadPair()).toBeNull();
});
