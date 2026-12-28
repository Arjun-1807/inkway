import { shift } from "@/replay/together";
import type { Replay } from "@/replay/types";
import { call, UploadError } from "./api";
import type { Person } from "./store";

/**
 * A room holds a few friends' maps. Each one is encrypted here, with a key that is only in the
 * link, after the #. Browsers don't send that part, so the server stores maps it can't read.
 * The other side of this is backend/app/rooms.py.
 */
export interface RoomLink {
  id: string;
  key: string;
}

export interface RoomView {
  /** Epoch seconds. */
  expires: number;
  /** Their ids, in the order they joined. */
  people: string[];
}

/** What this browser knows about a room it has been in. */
export interface Membership {
  key: string;
  expires: number;
  /** Closes the room. Only the browser that made it has this. */
  owner?: string;
  /** This browser's own map in the room. */
  me?: { id: string; token: string };
}

export const MAX_PEOPLE = 6;
export const MAX_NAME = 20;
/** The same as max_room_map_mb in the API. */
const MAX_SEALED = 2 * 1024 * 1024;
/** Far more than a map that fits in a room should unpack to. */
const MAX_UNPACKED = 40 * 1024 * 1024;
const IV_BYTES = 12;
const DAY = 86_400;

// --- the link -----------------------------------------------------------------------

const LINK = /^#([\w-]{22})\.([\w-]{22})$/;

export function parseLink(hash: string): RoomLink | null {
  const match = LINK.exec(hash);
  return match && { id: match[1], key: match[2] };
}

export const linkHash = ({ id, key }: RoomLink) => `#${id}.${key}`;

function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function importKey(key: string): Promise<CryptoKey> {
  const bytes = Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

// --- sealing maps -------------------------------------------------------------------

/** The room's id is part of the seal, so a map can't be moved to another room. */
const cipher = (iv: Uint8Array<ArrayBuffer>, room: string) => ({
  name: "AES-GCM",
  iv,
  additionalData: new TextEncoder().encode(room),
});

export async function seal(person: Person, { id, key }: RoomLink): Promise<Uint8Array<ArrayBuffer>> {
  const zipped = new Blob([JSON.stringify(person)]).stream().pipeThrough(new CompressionStream("gzip"));
  const plain = await new Response(zipped).arrayBuffer();
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt(cipher(iv, id), await importKey(key), plain);
  const out = new Uint8Array(IV_BYTES + sealed.byteLength);
  out.set(iv);
  out.set(new Uint8Array(sealed), IV_BYTES);
  return out;
}

/** Null if it wasn't sealed with this link, or isn't a map. */
export async function unseal(data: ArrayBuffer, { id, key }: RoomLink): Promise<Person | null> {
  try {
    const iv = new Uint8Array(data.slice(0, IV_BYTES));
    const plain = await crypto.subtle.decrypt(cipher(iv, id), await importKey(key), data.slice(IV_BYTES));
    return checkPerson(JSON.parse(await unzip(plain)));
  } catch {
    return null;
  }
}

async function unzip(data: ArrayBuffer): Promise<string> {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (let size = 0; ; ) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > MAX_UNPACKED) {
      void reader.cancel();
      throw new Error("Too big");
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** Anyone with the link can put anything in a room, so don't trust the shape of what comes out. */
export function checkPerson(value: unknown): Person | null {
  const { name, replay } = (value ?? {}) as Partial<Person>;
  if (typeof name !== "string" || !name.trim() || name.length > MAX_NAME) return null;
  return isReplay(replay) ? { name, replay } : null;
}

function isReplay(value: unknown): value is Replay {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Replay;
  const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const text = (v: unknown) => typeof v === "string" && v.length < 200;
  const lat = (v: unknown) => num(v) && Math.abs(v) <= 90;
  const lng = (v: unknown) => num(v) && Math.abs(v) <= 180;
  /** An index, or -1 for none. */
  const index = (list: unknown[], none = false) => (v: unknown) =>
    Number.isInteger(v) && (v as number) >= (none ? -1 : 0) && (v as number) < list.length;
  const rows = (list: unknown, ...checks: ((v: unknown) => boolean)[]) =>
    Array.isArray(list) && list.every((row) => Array.isArray(row) && checks.every((check, i) => check(row[i])));
  const inOrder = (list: [number, ...unknown[]][]) => list.every((row, i) => !i || row[0] >= list[i - 1][0]);

  return (
    r.version === 1 &&
    num(r.start) &&
    Math.abs(r.start) < 1e10 &&
    num(r.end) &&
    r.end > 0 &&
    r.end < 40 * 366 * DAY &&
    Array.isArray(r.modes) &&
    r.modes.every(text) &&
    Array.isArray(r.cities) &&
    r.cities.every((c) => typeof c === "object" && c !== null && text(c.name) && text(c.country) && lat(c.lat) && lng(c.lng)) &&
    rows(r.places, lat, lng, index(r.cities, true), (kind) => kind === null || kind === "home" || kind === "work") &&
    r.points?.length > 0 &&
    rows(r.points, num, lat, lng, index(r.modes, true)) &&
    rows(r.trips, num, num, index(r.modes), num) &&
    rows(r.stays, num, num, index(r.places)) &&
    rows(r.whereabouts, num, index(r.cities, true), (inside) => typeof inside === "boolean") &&
    rows(r.zones, num, num) &&
    rows(r.bases, num, lat, lng) &&
    [r.points, r.trips, r.stays, r.whereabouts, r.zones, r.bases].every(inOrder)
  );
}

/** Only what happened from `from` on. Places that were only visited before it are taken out too. */
export function since(replay: Replay, from: number): Replay {
  /** What was already true at `from` still counts. */
  const current = <T extends [number, ...unknown[]]>(rows: T[]): T[] => {
    const next = rows.findIndex(([t]) => t > from);
    const start = Math.max(0, (next < 0 ? rows.length : next) - 1);
    return rows.slice(start).map(([t, ...rest]) => [Math.max(t, from), ...rest] as T);
  };
  const keep = <T,>(list: T[], used: number[]) => {
    const kept = [...new Set(used.filter((i) => i >= 0))].sort((a, b) => a - b);
    const moved = new Map(kept.map((old, i) => [old, i]));
    return { list: kept.map((i) => list[i]), to: (i: number) => moved.get(i) ?? -1 };
  };
  const stays = replay.stays.filter(([, end]) => end > from).map(([s, e, p]): Replay["stays"][number] => [Math.max(s, from), e, p]);
  const whereabouts = current(replay.whereabouts);
  const places = keep(replay.places, stays.map((s) => s[2]));
  const cities = keep(replay.cities, [...places.list.map((p) => p[2]), ...whereabouts.map((w) => w[1])]);
  const cut: Replay = {
    ...replay,
    points: replay.points.filter(([t]) => t >= from),
    trips: replay.trips.filter(([start]) => start >= from),
    stays: stays.map(([s, e, p]) => [s, e, places.to(p)]),
    places: places.list.map(([lat, lng, city, kind]) => [lat, lng, cities.to(city), kind]),
    cities: cities.list,
    whereabouts: whereabouts.map(([t, city, inside]) => [t, cities.to(city), inside]),
    zones: current(replay.zones),
    bases: current(replay.bases),
  };
  return shift(cut, replay.start + from, replay.end - from);
}

// --- the server ---------------------------------------------------------------------

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const path = (...parts: string[]) => ["/api/v1/rooms", ...parts].join("/");

export async function createRoom(): Promise<RoomLink> {
  const { id, token, expires } = await (await call(path(), { method: "POST" })).json();
  const key = newKey();
  remember(id, { key, expires, owner: token });
  return { id, key };
}

export async function lookInRoom(id: string): Promise<RoomView> {
  return (await call(path(id))).json();
}

/** Null if they've just left, or their map can't be opened. */
export async function readMap(link: RoomLink, person: string): Promise<Person | null> {
  try {
    return await unseal(await (await call(path(link.id, "people", person))).arrayBuffer(), link);
  } catch (e) {
    if (e instanceof UploadError && e.code === "person_gone") return null;
    throw e;
  }
}

/** Resolves to how many years were kept, if the whole map was too big, or null if it all fitted. */
export async function joinRoom(link: RoomLink, person: Person, expires: number): Promise<number | null> {
  let sealed = await seal(person, link);
  let kept: number | null = null;
  for (const years of [5, 3, 2, 1]) {
    if (sealed.length <= MAX_SEALED) break;
    const from = person.replay.end - years * 366 * DAY;
    if (from <= 0) continue;
    sealed = await seal({ ...person, replay: since(person.replay, from) }, link);
    kept = years;
  }
  const response = await call(path(link.id, "people"), {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: sealed,
  });
  const me = await response.json();
  remember(link.id, { ...recall(link.id), key: link.key, expires, me });
  return kept;
}

export async function removePerson(room: string, person: string, token: string): Promise<void> {
  await call(path(room, "people", person), { method: "DELETE", headers: auth(token) });
}

export async function closeRoom(room: string, token: string): Promise<void> {
  await call(path(room), { method: "DELETE", headers: auth(token) });
  forget(room);
}

// --- rooms this browser has been in -------------------------------------------------

const PREFIX = "inkway-room-";
/** Holds them when storage is blocked. */
const unsaved = new Map<string, Membership>();

export function remember(id: string, membership: Membership): void {
  try {
    localStorage.setItem(PREFIX + id, JSON.stringify(membership));
  } catch {
    unsaved.set(id, membership);
  }
}

export function recall(id: string): Membership | null {
  try {
    const saved = localStorage.getItem(PREFIX + id);
    if (saved) return JSON.parse(saved);
  } catch {
    // Blocked.
  }
  return unsaved.get(id) ?? null;
}

export function forget(id: string): void {
  unsaved.delete(id);
  try {
    localStorage.removeItem(PREFIX + id);
  } catch {
    // Blocked, so it was never there.
  }
}

/** Newest first. Expired ones are forgotten. */
export function recallAll(): (RoomLink & Membership)[] {
  let ids = [...unsaved.keys()];
  try {
    ids = ids.concat(Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length)));
  } catch {
    // Blocked.
  }
  const rooms: (RoomLink & Membership)[] = [];
  for (const id of ids) {
    const membership = recall(id);
    if (membership && membership.expires * 1000 > Date.now()) rooms.push({ id, ...membership });
    else forget(id);
  }
  return rooms.sort((a, b) => b.expires - a.expires);
}
