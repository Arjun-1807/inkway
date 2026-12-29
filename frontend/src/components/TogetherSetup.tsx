import Link from "next/link";
import { useEffect, useState } from "react";
import { createReplay, UploadError, wakeServer } from "@/lib/api";
import { covered } from "@/lib/format";
import { KEEP_DAYS, loadReplay, savePair, type Pair, type Person } from "@/lib/store";
import { PEOPLE_COLORS } from "@/replay/group";
import { align } from "@/replay/together";
import type { Replay } from "@/replay/types";
import { HomeLink } from "./HomeLink";
import { Sign } from "./Sign";
import { ignoreDrops, Slot, Working, type Choice } from "./Slot";
import { useLocale } from "./useLocale";
import styles from "./TogetherSetup.module.css";

/** For anyone who doesn't type a name. */
export const FALLBACK_NAMES = ["You", "Your friend"];

type Status =
  | { step: "idle" }
  | { step: "working"; label: string; slow: boolean }
  | { step: "failed"; message: string };

/** Two people, a file each. They're uploaded one after the other, and never sent together. */
export function TogetherSetup({ onReady }: { onReady: (pair: Pair) => void }) {
  const locale = useLocale();
  const [names, setNames] = useState(["", ""]);
  const [choices, setChoices] = useState<(Choice | null)[]>([null, null]);
  const [saved, setSaved] = useState<Replay | null>(null);
  const [status, setStatus] = useState<Status>({ step: "idle" });

  useEffect(() => {
    wakeServer();
    void loadReplay().then(setSaved);
    return ignoreDrops();
  }, []);

  const set = <T,>(list: T[], i: number, value: T) => list.map((old, k) => (k === i ? value : old));
  const nameOf = (i: number) => names[i].trim() || FALLBACK_NAMES[i];
  const choose = (i: number, choice: Choice | null) => {
    setChoices((all) => set(all, i, choice));
    setStatus({ step: "idle" });
  };

  const draw = async () => {
    const [first, second] = choices;
    if (!first || !second) return;
    if ("files" in first && "files" in second && sameFiles(first.files, second.files)) {
      setStatus({ step: "failed", message: "That’s the same file twice. Choose one from each person." });
      return;
    }
    const people: Person[] = [];
    let slow: ReturnType<typeof setTimeout> | undefined;
    for (const [i, choice] of [first, second].entries()) {
      try {
        if ("replay" in choice) {
          people.push({ name: names[i].trim(), replay: choice.replay });
          continue;
        }
        const replay = await createReplay(choice.files, (step) => {
          clearTimeout(slow);
          setStatus({ step: "working", label: `${step === "reading" ? "Reading" : "Drawing"} file ${i + 1} of 2`, slow: false });
          slow = setTimeout(() => setStatus((s) => (s.step === "working" ? { ...s, slow: true } : s)), 8000);
        });
        people.push({ name: names[i].trim(), replay });
        // If the other file fails, this one needn't be uploaded again.
        setChoices((all) => set(all, i, { files: choice.files, replay }));
      } catch (e) {
        const problem = e instanceof UploadError ? e.message : "Something went wrong reading this file. Try again.";
        setStatus({ step: "failed", message: `File ${i + 1} (${nameOf(i)}): ${problem}` });
        return;
      } finally {
        clearTimeout(slow);
      }
    }
    const pair = people as Pair;
    if (!align(pair.map((p) => p.replay))) {
      const dates = pair.map(({ replay }, i) => `${nameOf(i)}: ${covered(replay, locale)}`).join(". ");
      setStatus({ step: "failed", message: `These files don’t cover any of the same dates. ${dates}.` });
      return;
    }
    await savePair(pair);
    onReady(pair);
  };

  const working = status.step === "working";
  return (
    <main className={styles.page}>
      <HomeLink />
      <Sign className={styles.sign}>
        <h1>Two people, one map</h1>
        <p>Add a Timeline file from each of you. Wherever you were in the same place at the same time turns gold.</p>
        <p>
          More of you, or on different phones? <Link href="/room">Make a room</Link>
        </p>
      </Sign>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void draw();
        }}
      >
        {[0, 1].map((i) => (
          <Slot
            key={i}
            label={i === 0 ? "First person" : "Second person"}
            color={PEOPLE_COLORS[i]}
            placeholder={FALLBACK_NAMES[i]}
            name={names[i]}
            choice={choices[i]}
            saved={i === 0 ? saved : null}
            disabled={working}
            onName={(name) => setNames((all) => set(all, i, name))}
            onChoose={(choice) => choose(i, choice)}
          />
        ))}
        <div aria-live="polite">
          {status.step === "working" ? (
            <Working label={status.label} slow={status.slow} />
          ) : (
            <button className={styles.draw} disabled={!choices[0] || !choices[1]}>
              Draw our map
            </button>
          )}
        </div>
      </form>
      {status.step === "failed" && (
        <Sign tone="warning" className={styles.warning} role="alert">
          <p>{status.message}</p>
        </Sign>
      )}
      <div className={styles.notes}>
        <p>
          Only add a file its owner gave you for this. The map shows where they’ve been, including home. Nothing is
          stored on the server; the map stays in this browser for {KEEP_DAYS} days, or until you delete it.
        </p>
        <p className={styles.links}>
          <Link href="/#export">Where do I get the file?</Link>
          <Link href="/together?sample">See a made-up pair</Link>
          <Link href="/">Just my map</Link>
        </p>
      </div>
    </main>
  );
}

const sameFiles = (a: File[], b: File[]) =>
  a.length === b.length &&
  a.every((f, i) => f.name === b[i].name && f.size === b[i].size && f.lastModified === b[i].lastModified);
