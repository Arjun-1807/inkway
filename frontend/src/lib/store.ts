import type { Replay } from "@/replay/types";

/**
 * The last map is kept in this browser only, so a refresh doesn't mean uploading again.
 * If storage is blocked (some private windows), it lasts until the tab closes.
 */
const DB = "timeline";
const STORE = "replays";
const KEY = "latest";

let current: Replay | null = null;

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
  current = replay;
  await run("readwrite", (s) => s.put(replay, KEY));
}

export async function loadReplay(): Promise<Replay | null> {
  current ??= await run<Replay | null>("readonly", (s) => s.get(KEY));
  return current?.version === 1 ? current : null;
}

export async function deleteReplay(): Promise<void> {
  current = null;
  await run("readwrite", (s) => s.delete(KEY));
}

export async function loadSample(): Promise<Replay> {
  const response = await fetch("/sample.json");
  if (!response.ok) throw new Error("The sample didn't load.");
  return response.json();
}
