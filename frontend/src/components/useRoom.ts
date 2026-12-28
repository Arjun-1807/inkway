import { useCallback, useEffect, useRef, useState } from "react";
import { UploadError } from "@/lib/api";
import { forget, lookInRoom, readMap, recall, remember, type Membership, type RoomLink } from "@/lib/rooms";
import type { Person } from "@/lib/store";

export interface RoomMember {
  id: string;
  /** Null if their map couldn't be opened. */
  person: Person | null;
}

export interface RoomState {
  /** Null until the first answer. */
  members: RoomMember[] | null;
  /** Epoch seconds. */
  expires: number;
  /** What this browser may do here. */
  mine: Membership | null;
  /** Why the room can't be used any more. */
  gone: string | null;
  /** A problem that may pass. */
  problem: string | null;
}

const POLL = 5_000;
/** Somebody left the page open: look less often, so it doesn't use up the store's free allowance. */
const SLOW_POLL = 60_000;
const SLOW_AFTER = 10 * 60_000;

/** Keep up with who is in a room, while `watching`. */
export function useRoom(link: RoomLink, watching: boolean) {
  const [room, setRoom] = useState<RoomState>({ members: null, expires: 0, mine: null, gone: null, problem: null });
  /** Maps never change once they're in a room, so each is fetched once. */
  const opened = useRef(new Map<string, Person | null>());
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const { people, expires } = await lookInRoom(link.id);
      await Promise.all(
        people.map(async (id) => {
          if (!opened.current.has(id)) opened.current.set(id, await readMap(link, id));
        }),
      );
      if (turn !== latest.current) return;
      let mine = recall(link.id);
      if (mine?.me && !people.includes(mine.me.id)) {
        // Whoever made the room took it out.
        mine = { ...mine, me: undefined };
        remember(link.id, mine);
      }
      const members = people.map((id) => ({ id, person: opened.current.get(id) ?? null }));
      setRoom((r) => ({
        // The same list if nobody came or went, so the maps aren't compared again.
        members: r.members?.map((m) => m.id).join() === people.join() ? r.members : members,
        expires,
        mine,
        gone: null,
        problem: null,
      }));
    } catch (e) {
      if (turn !== latest.current) return;
      const message = e instanceof UploadError ? e.message : "Something went wrong opening this room.";
      const gone = e instanceof UploadError && e.code === "room_gone";
      if (gone) {
        forget(link.id);
        opened.current.clear();
      }
      setRoom((r) => (gone ? { ...r, members: null, gone: message, problem: null } : { ...r, problem: message }));
    }
  }, [link]);

  const over = room.gone !== null;
  useEffect(() => {
    if (!watching || over) return;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      clearTimeout(timer);
      if (!document.hidden) await refresh();
      if (!stopped) {
        clearTimeout(timer);
        timer = setTimeout(tick, Date.now() - started > SLOW_AFTER ? SLOW_POLL : POLL);
      }
    };
    const shown = () => {
      if (!document.hidden) void tick();
    };
    void tick();
    document.addEventListener("visibilitychange", shown);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", shown);
    };
  }, [watching, over, refresh]);

  return { room, refresh };
}
