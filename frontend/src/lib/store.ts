import type { Replay } from "@/replay/types";

/**
 * The last map, and the last one made with a friend, are kept in this browser only, so a refresh
 * doesn't mean uploading again. They expire KEEP_DAYS after the upload. A closed site can't run
 * code, so an expired map is deleted the next time the site is opened.
 * If storage is blocked (some private windows), it lasts until the tab closes.
 */
const DB = "inkway";
const STORE = "replays";
export const KEEP_DAYS = 7;
const KEEP_MS = KEEP_DAYS * 86_400_000;

interface Saved<T> {
  replay: T;
  /** Epoch milliseconds. */
  savedAt: number;
}

export interface Person {
  /** Empty if they didn't give one. */
  name: string;
  replay: Replay;
}

/** Two people on one map, in the order they were added. */
export type Pair = [Person, Person];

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

/** One saved thing. `usable` turns away anything written by an older version of the site. */
function shelf<T>(key: string, usable: (value: T) => boolean) {
  let current: Saved<T> | null = null;

  const save = async (replay: T): Promise<void> => {
    const saved: Saved<T> = { replay, savedAt: Date.now() };
    current = saved;
    await run("readwrite", (s) => s.put(saved, key));
  };

  /** Whether the browser confirmed it. */
  const remove = async (): Promise<boolean> => {
    current = null;
    // A finished delete gives undefined. Only a failure gives null.
    return (await run("readwrite", (s) => s.delete(key))) !== null;
  };

  const load = async (): Promise<T | null> => {
    current ??= await run<Saved<T> | null>("readonly", (s) => s.get(key));
    if (!current) return null;
    // Maps saved before expiry existed have no savedAt. Their age is unknown, so they go too.
    const fresh = Date.now() - current.savedAt < KEEP_MS;
    if (fresh && usable(current.replay)) return current.replay;
    await remove();
    return null;
  };

  /** When it will expire, in epoch milliseconds. Null until it's loaded, or if there's nothing. */
  const expiry = () => current && current.savedAt + KEEP_MS;

  return { save, load, remove, expiry };
}

export const { save: saveReplay, load: loadReplay, remove: deleteReplay, expiry: replayExpiry } = shelf<Replay>(
  "latest",
  (r) => r.version === 1,
);

export const { save: savePair, load: loadPair, remove: deletePair } = shelf<Pair>("pair", (people) =>
  people.every((p) => p.replay.version === 1),
);

async function fetchSample(name: string): Promise<Replay> {
  const response = await fetch(`/${name}.json`);
  if (!response.ok) throw new Error("The sample didn't load.");
  return response.json();
}

export const loadSample = () => fetchSample("sample");

/** The invented traveller from Lisbon, and an invented friend in Porto. */
export async function loadSamplePair(): Promise<Pair> {
  const [a, b] = await Promise.all([loadSample(), fetchSample("sample-friend")]);
  return [{ name: "Inês", replay: a }, { name: "Tomás", replay: b }];
}
