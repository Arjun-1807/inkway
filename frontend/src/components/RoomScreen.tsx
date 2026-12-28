"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createReplay, UploadError, wakeServer } from "@/lib/api";
import { covered, formatDate, listNames } from "@/lib/format";
import {
  closeRoom, createRoom, joinRoom, linkHash, MAX_PEOPLE, parseLink, recallAll, removePerson, type RoomLink,
} from "@/lib/rooms";
import { loadReplay, type Person } from "@/lib/store";
import { PEOPLE_COLORS } from "@/replay/group";
import { align } from "@/replay/together";
import type { Replay } from "@/replay/types";
import { GroupStage } from "./GroupStage";
import { Popup } from "./Popup";
import { Sign } from "./Sign";
import { ignoreDrops, Slot, Working, type Choice } from "./Slot";
import { useLocale } from "./useLocale";
import { useRoom, type RoomMember } from "./useRoom";
import popup from "./Popup.module.css";
import setup from "./TogetherSetup.module.css";
import styles from "./RoomScreen.module.css";

const messageOf = (e: unknown) => (e instanceof UploadError ? e.message : "Something went wrong. Try again.");

const onHash = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};

export function RoomScreen() {
  // The server never sees this part of the address, so it can't render the room.
  const hash = useSyncExternalStore(onHash, () => window.location.hash, () => null);
  const link = useMemo(() => parseLink(hash ?? ""), [hash]);
  if (hash === null) return <main className={setup.page} />;
  return link ? <Room key={hash} link={link} /> : <Entrance broken={hash.length > 1} />;
}

/** No room in the address: make one, or go back to one. */
function Entrance({ broken }: { broken: boolean }) {
  const locale = useLocale();
  const [rooms] = useState(recallAll);
  const [making, setMaking] = useState(false);
  const [slow, setSlow] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(wakeServer, []);

  const make = async () => {
    setMaking(true);
    setProblem(null);
    const timer = setTimeout(() => setSlow(true), 8000);
    try {
      window.location.hash = linkHash(await createRoom());
    } catch (e) {
      setProblem(messageOf(e));
      setMaking(false);
    } finally {
      clearTimeout(timer);
      setSlow(false);
    }
  };

  return (
    <main className={setup.page}>
      <Sign className={setup.sign}>
        <h1>Where were we together?</h1>
        <p>
          Make a room and send your friends the link. Everyone adds their own Timeline from their own phone, and the
          places you shared turn gold.
        </p>
      </Sign>
      {broken && (
        <Sign tone="warning" className={setup.warning} role="alert">
          <p>That link is missing its last part. Ask for it again, and copy all of it.</p>
        </Sign>
      )}
      <div aria-live="polite">
        {making ? (
          <Working label="Making your room" slow={slow} />
        ) : (
          <button className={setup.draw} onClick={() => void make()}>
            Make a room
          </button>
        )}
      </div>
      {problem && (
        <Sign tone="warning" className={setup.warning} role="alert">
          <p>{problem}</p>
        </Sign>
      )}
      {rooms.length > 0 && (
        <section className={styles.rooms}>
          <h2>Your rooms</h2>
          <ul>
            {rooms.map((r) => (
              <li key={r.id}>
                <a href={linkHash(r)}>
                  {r.owner ? "A room you made" : "A room you joined"}, open until {until(r.expires, locale)}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className={setup.notes}>
        <p>
          A room holds up to {MAX_PEOPLE} people and lasts 7 days. Maps are encrypted before they’re stored, and only
          the link can open them.
        </p>
        <p className={setup.links}>
          <Link href="/together?sample">See a made-up pair</Link>
          <Link href="/together">Add two files on this device</Link>
          <Link href="/">Just my map</Link>
        </p>
      </div>
    </main>
  );
}

type Asking = { ask: "close" } | { ask: "remove"; member: RoomMember; name: string } | null;

function Room({ link }: { link: RoomLink }) {
  const locale = useLocale();
  const [showing, setShowing] = useState<Person[] | null>(null);
  const { room, refresh } = useRoom(link, showing === null);
  const [asking, setAsking] = useState<Asking>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(ignoreDrops, []);

  const { members, mine } = room;
  const people = useMemo(() => (members ?? []).flatMap((m) => m.person ?? []), [members]);
  const ready = useMemo(() => people.length > 1 && align(people.map((p) => p.replay)) !== null, [people]);

  if (showing) {
    const names = showing.map((p) => p.name);
    return (
      <GroupStage
        people={showing}
        names={names}
        title={names.length > 3 ? `${names.length} people` : listNames(names)}
        newLabel="Back to room"
        onNew={() => setShowing(null)}
      />
    );
  }
  if (room.gone) {
    return (
      <main className={setup.page}>
        <Sign className={setup.sign}>
          <h1>This room is closed</h1>
          <p>{room.gone} The maps in it have been deleted.</p>
        </Sign>
        <a className={styles.button} href="/room">
          Make a new room
        </a>
      </main>
    );
  }
  if (!members) {
    return (
      <main className={setup.page}>
        {room.problem ? (
          <Sign tone="warning" className={setup.warning} role="alert">
            <p>{room.problem}</p>
          </Sign>
        ) : (
          <Opening />
        )}
      </main>
    );
  }

  // Joining with the wrong key would lock a map that nobody else could open.
  if (members.length && !people.length) {
    return (
      <main className={setup.page}>
        <Sign tone="warning" className={setup.warning} role="alert">
          <p>This link is damaged, so it can’t open the maps in this room. Ask for it again, and copy all of it.</p>
        </Sign>
      </main>
    );
  }

  const me = mine?.me;
  const guest = !me && !mine?.owner && people.length > 0;
  const full = members.length >= MAX_PEOPLE;
  return (
    <main className={setup.page}>
      <Sign className={setup.sign}>
        {guest ? (
          <>
            <h1>Where were you together?</h1>
            <p>
              {listNames(people.map((p) => p.name))} {people.length === 1 ? "is" : "are"} in this room. Add your
              Timeline, and the places you shared turn gold.
            </p>
          </>
        ) : (
          <>
            <h1>{members.length ? "Who’s here" : "Your room is open"}</h1>
            <p>Send the link to your friends. They’ll show up here as they add their Timeline.</p>
            <Invite />
          </>
        )}
      </Sign>

      {members.length > 0 && (
        <ul className={styles.members}>
          {members.map((m, i) => {
            const name = m.person?.name ?? "Someone";
            const isMe = m.id === me?.id;
            return (
              <li key={m.id} style={{ "--person": PEOPLE_COLORS[colorOf(members, i)] } as React.CSSProperties}>
                <i aria-hidden />
                <div>
                  <strong>
                    {name}
                    {isMe && " (you)"}
                  </strong>
                  <span>{m.person ? covered(m.person.replay, locale) : "This map couldn’t be opened."}</span>
                </div>
                {(isMe || mine?.owner) && (
                  <button aria-label={isMe ? "Take out my map" : `Remove ${name}`} onClick={() => setAsking({ ask: "remove", member: m, name })}>
                    {isMe ? "Take out" : "Remove"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!me && !full && (
        <Join
          link={link}
          expires={room.expires}
          color={PEOPLE_COLORS[people.length]}
          onJoined={(kept) => {
            setNotice(kept === null ? null : `Your map was too big for a room, so only the last ${kept === 1 ? "year" : `${kept} years`} went in.`);
            return refresh();
          }}
        />
      )}
      {!me && full && <p className={styles.waiting}>This room is full. It holds {MAX_PEOPLE} people.</p>}
      {notice && <p className={styles.waiting}>{notice}</p>}

      {ready ? (
        <button className={setup.draw} onClick={() => setShowing(people)}>
          {people.length > 2 ? `Play our map (${people.length} people)` : "Play our map"}
        </button>
      ) : (
        <p className={styles.waiting} aria-live="polite">
          {people.length > 1
            ? "These maps don’t cover any of the same dates, so there’s nothing to compare yet."
            : "The map starts once two people are in."}
        </p>
      )}
      {room.problem && (
        <Sign tone="warning" className={setup.warning} role="alert">
          <p>{room.problem}</p>
        </Sign>
      )}

      <div className={setup.notes}>
        <p>
          Anyone with this link can see every map in the room, including where people live, so only send it to friends.
          Maps are encrypted before they’re stored, and the server can’t open them. Everything is deleted on{" "}
          {until(room.expires, locale)}.
        </p>
        <p className={setup.links}>
          <Link href="/#export">Where do I get the file?</Link>
          <Link href="/">Just my map</Link>
          {mine?.owner && (
            <button className={styles.textButton} onClick={() => setAsking({ ask: "close" })}>
              Close this room
            </button>
          )}
        </p>
      </div>

      {asking?.ask === "close" && (
        <Confirm
          title="Close this room?"
          action="Close room"
          run={() => closeRoom(link.id, mine!.owner!)}
          onDone={refresh}
          onClose={() => setAsking(null)}
        >
          Everyone’s maps are deleted from it now, and the link stops working.
        </Confirm>
      )}
      {asking?.ask === "remove" && (
        <Confirm
          title={asking.member.id === me?.id ? "Take out your map?" : `Remove ${asking.name}?`}
          action={asking.member.id === me?.id ? "Take it out" : "Remove"}
          run={() => removePerson(link.id, asking.member.id, asking.member.id === me?.id ? me.token : mine!.owner!)}
          onDone={refresh}
          onClose={() => setAsking(null)}
        >
          The map is deleted from the room. Anyone looking at it right now can see it until they leave the page.
        </Confirm>
      )}
    </main>
  );
}

/** Maps that couldn't be opened aren't played, so they don't use up a colour. */
const colorOf = (members: RoomMember[], i: number) => members.slice(0, i).filter((m) => m.person).length;

const until = (expires: number, locale: string) => {
  const local = new Date(expires * 1000);
  return formatDate(local, locale, { timeZone: undefined, day: "numeric", month: "long" });
};

function Opening() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, []);
  return <Working label="Opening the room" slow={slow} />;
}

function Invite() {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const url = window.location.href;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("yes");
      setTimeout(() => setCopied(null), 2500);
    } catch {
      setCopied("failed");
    }
  };
  return (
    <div className={styles.invite}>
      <input readOnly value={url} aria-label="Link to this room" onFocus={(e) => e.target.select()} />
      <button onClick={() => void copy()}>{copied === "yes" ? "Copied" : "Copy link"}</button>
      {"share" in navigator && (
        <button onClick={() => void navigator.share({ title: "Where were we together?", url }).catch(() => {})}>Share</button>
      )}
      <p role="status">{copied === "failed" && "Your browser didn’t allow that. Select the link and copy it."}</p>
    </div>
  );
}

function Join({ link, expires, color, onJoined }: {
  link: RoomLink;
  expires: number;
  color: string;
  onJoined: (kept: number | null) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [choice, setChoice] = useState<Choice | null>(null);
  const [saved, setSaved] = useState<Replay | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => void loadReplay().then(setSaved), []);

  const join = async () => {
    if (!choice || !name.trim()) return;
    setProblem(null);
    const timer = setTimeout(() => setSlow(true), 8000);
    try {
      let replay: Replay;
      if ("replay" in choice) replay = choice.replay;
      else {
        replay = await createReplay(choice.files, (step) => setWorking(step === "reading" ? "Reading your file" : "Drawing your map"));
        // If the next step fails, it needn't be uploaded again.
        setChoice({ files: choice.files, replay });
      }
      setWorking("Locking it and adding it to the room");
      await onJoined(await joinRoom(link, { name: name.trim(), replay }, expires));
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      clearTimeout(timer);
      setSlow(false);
      setWorking(null);
    }
  };

  return (
    <form
      className={setup.form}
      onSubmit={(e) => {
        e.preventDefault();
        void join();
      }}
    >
      <Slot
        label="You"
        color={color}
        placeholder="Your name"
        name={name}
        choice={choice}
        saved={saved}
        disabled={working !== null}
        onName={setName}
        onChoose={(c) => {
          setChoice(c);
          setProblem(null);
        }}
      />
      <div aria-live="polite">
        {working ? (
          <Working label={working} slow={slow} />
        ) : (
          <button className={styles.button} disabled={!choice || !name.trim()}>
            {choice && !name.trim() ? "Type your name to go in" : "Add my map to the room"}
          </button>
        )}
      </div>
      {problem && (
        <Sign tone="warning" className={setup.warning} role="alert">
          <p>{problem}</p>
        </Sign>
      )}
    </form>
  );
}

function Confirm({ title, action, run, onDone, onClose, children }: {
  title: string;
  action: string;
  run: () => Promise<void>;
  onDone: () => Promise<void>;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const confirm = async () => {
    setBusy(true);
    try {
      await run();
      await onDone();
      onClose();
    } catch (e) {
      setProblem(messageOf(e));
      setBusy(false);
    }
  };
  return (
    <Popup title={title} onClose={onClose}>
      <p>{children}</p>
      {problem && <p role="alert">{problem}</p>}
      <div className={popup.actions}>
        <button onClick={onClose}>Cancel</button>
        <button className={popup.danger} disabled={busy} onClick={() => void confirm()}>
          {action}
        </button>
      </div>
    </Popup>
  );
}
