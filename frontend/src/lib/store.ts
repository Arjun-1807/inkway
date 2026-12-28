import type { Replay } from "@/replay/types";

/**
 * The last map is kept in this browser only, so a refresh doesn't mean uploading again.
 * It expires KEEP_DAYS after the upload. A closed site can't run code, so the expired map is
 * deleted the next time the site is opened.
 * If storage is blocked (some private windows), it lasts until the tab closes.
 */
const DB = "timeline";
const STORE = "replays";
const KEY = "latest";
export const KEEP_DAYS = 7;

interface Saved {
  replay: Replay;
  /** Epoch milliseconds. */
  savedAt: number;
}

let current: Saved | null = null;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const db = await open();
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      transaction.onerror = transaction.onabort = () => {
        db.close();
        reject(transaction.error);
      };
    });
  } catch {
    return null;
  }
}

export async function saveReplay(replay: Replay): Promise<void> {
  const saved: Saved = { replay, savedAt: Date.now() };
  current = saved;
  await run("readwrite", (s) => s.put(saved, KEY));
}

export async function loadReplay(): Promise<Replay | null> {
  current ??= await run<Saved | null>("readonly", (s) => s.get(KEY));
  if (!current) return null;
  // Maps saved before expiry existed have no savedAt. Their age is unknown, so they go too.
  const fresh = Date.now() - current.savedAt < KEEP_DAYS * 86_400_000;
  if (fresh && current.replay.version === 1) return current.replay;
  await deleteReplay();
  return null;
}

/** Whether the browser confirmed it. */
export async function deleteReplay(): Promise<boolean> {
  current = null;
  // A finished delete gives undefined. Only a failure gives null.
  return (await run("readwrite", (s) => s.delete(KEY))) !== null;
}

export async function loadSample(): Promise<Replay> {
  const response = await fetch("/sample.json");
  if (!response.ok) throw new Error("The sample didn't load.");
  return response.json();
}
