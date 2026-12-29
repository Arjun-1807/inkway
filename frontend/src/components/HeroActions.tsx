import Link from "next/link";
import { covered, localDay } from "@/lib/format";
import type { Replay } from "@/replay/types";
import { useLocale } from "./useLocale";
import styles from "./HeroActions.module.css";

function Arrow() {
  return (
    <svg className={styles.arrow} viewBox="0 0 24 24" aria-hidden>
      <path d="M5 12h13M12.5 6.5 18 12l-5.5 5.5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** For someone who has been here before: straight back to the map in this browser. */
export function SavedMap({ replay, expires, onDelete }: {
  replay: Replay;
  /** Epoch milliseconds. */
  expires: number;
  onDelete: () => void;
}) {
  const locale = useLocale();
  return (
    <div className={styles.saved}>
      <Link href="/map" className={styles.open}>
        <svg className={styles.route} viewBox="0 0 40 40" aria-hidden>
          <path d="M8 32C8 20 20 28 20 18S30 16 31 9" pathLength={1} />
          <circle cx={8} cy={32} r={3.5} />
          <circle cx={31} cy={9} r={5} />
        </svg>
        <span>
          <strong>See my map</strong>
          <small>{covered(replay, locale)}</small>
        </span>
        <Arrow />
      </Link>
      <p>
        Saved in this browser until {localDay(expires / 1000, locale)}. <button onClick={onDelete}>Delete it</button>
      </p>
    </div>
  );
}

/** The two ways to put more than one person on a map. */
export function WithFriends({ hasPair }: {
  /** Whether a map of two people is saved in this browser. */
  hasPair: boolean;
}) {
  return (
    <section className={styles.friends} aria-labelledby="friends">
      <h2 id="friends">Been places with friends?</h2>
      <div>
        <Link href="/room" className={styles.friend}>
          <svg className={styles.room} viewBox="0 0 24 24" aria-hidden>
            <circle cx={12} cy={12} r={4} />
            <circle cx={4} cy={6} r={2.6} />
            <circle cx={20} cy={6} r={2.6} />
            <circle cx={12} cy={21} r={2.6} />
          </svg>
          <strong>Make a room</strong>
          <span>Share a link. Everyone adds their own map.</span>
          <Arrow />
        </Link>
        <Link href="/together" className={styles.friend}>
          <svg className={styles.files} viewBox="0 0 24 24" aria-hidden>
            <rect x={1.5} y={4} width={8.5} height={12} rx={1.8} />
            <rect x={14} y={8} width={8.5} height={12} rx={1.8} />
          </svg>
          <strong>{hasPair ? "See our map" : "Add two files"}</strong>
          <span>{hasPair ? "The two of you, saved in this browser." : "Have both files here? Add them yourself."}</span>
          <Arrow />
        </Link>
      </div>
    </section>
  );
}
