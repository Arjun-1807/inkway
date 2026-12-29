import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ranges } from "@/lib/format";
import { deletePair, type Person } from "@/lib/store";
import { GroupPlayer, type GroupFrame } from "@/replay/group";
import type { PlaybackOptions } from "@/replay/playback";
import { align } from "@/replay/together";
import { DeleteMap } from "./DeleteMap";
import { GroupHud } from "./GroupHud";
import { HomeLink } from "./HomeLink";
import { Sign } from "./Sign";
import { SPEEDS, Transport } from "./Transport";
import { usePlayback } from "./usePlayer";
import { useShortcuts } from "./useShortcuts";
import styles from "./ReplayScreen.module.css";

/** Several people's maps, played as one. The people have to share some dates: see `align`. */
export function GroupStage({ people, names, title, deletable = false, newLabel, onNew }: {
  people: Person[];
  names: string[];
  /** Everyone, in words. */
  title: string;
  /** Whether this is the pair saved in this browser. */
  deletable?: boolean;
  newLabel?: string;
  onNew: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const members = useMemo(() => align(people.map((p) => p.replay)), [people]);
  const options = useMemo(() => (members ? ranges(members[0].replay) : []), [members]);
  const [range, setRange] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [portrait, setPortrait] = useState(false);
  const [clean, setClean] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const padding = useCallback(() => {
    const narrow = (container.current?.clientWidth ?? window.innerWidth) < 700;
    if (narrow) {
      // The ending takes up the top half: see .ending in GroupHud.module.css.
      const closingTop = clean ? undefined : (container.current?.clientHeight ?? window.innerHeight) * 0.42 + 30;
      return { top: Math.max(190, 120 + 26 * people.length), right: 20, bottom: clean ? 130 : 235, left: 20, closingTop };
    }
    return { top: 50, right: 60, bottom: clean ? 50 : 130, left: 370 };
  }, [clean, people.length]);

  const create = useMemo(
    () =>
      members &&
      ((shared: PlaybackOptions<GroupFrame>) =>
        new GroupPlayer({ ...shared, members, range: [options[0].from, options[0].to] })),
    [members, options],
  );
  const { player, frame, error } = usePlayback(container, create, { interactive: true, padding });

  useEffect(() => player?.redraw(), [player, clean, portrait]);

  const changeSpeed = useCallback(() => {
    if (!player) return;
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    player.setSpeed(next);
    setSpeed(next);
  }, [player, speed]);
  const togglePortrait = useCallback(() => setPortrait((v) => !v), []);
  useShortcuts(deleting ? null : player, { onSpeed: changeSpeed, onClean: setClean, onPortrait: togglePortrait });

  return (
    <main className={styles.screen}>
      <div className={`${styles.stage} ${portrait ? styles.portrait : ""}`}>
        <div ref={container} className={styles.map} />
        {!clean && <HomeLink onMap />}
        {error && (
          <div className={styles.center}>
            <Sign tone="warning" className={styles.message} role="alert">
              <p>{error}</p>
            </Sign>
          </div>
        )}
        {player && frame && !error && (
          <>
            <GroupHud names={names} title={title} player={player} frame={frame} clean={clean} />
            {clean ? (
              // Any click brings the controls back, so nobody gets stuck without a keyboard.
              <button className={styles.reveal} aria-label="Show controls" onClick={() => setClean(false)} />
            ) : (
              <Transport
                player={player}
                frame={frame}
                speed={speed}
                portrait={portrait}
                ranges={options}
                range={range}
                onRange={(i) => {
                  setRange(i);
                  player.setRange(options[i].from, options[i].to);
                }}
                onSpeed={changeSpeed}
                onPortrait={togglePortrait}
                onClean={() => {
                  setClean(true);
                  player.play();
                }}
                onDelete={
                  deletable
                    ? () => {
                        player.pause();
                        setDeleting(true);
                      }
                    : undefined
                }
                newLabel={newLabel}
                onNew={onNew}
              />
            )}
          </>
        )}
      </div>
      {deleting && (
        <DeleteMap remove={deletePair} onDeleted={onNew} onClose={() => setDeleting(false)}>
          To see it again, you’d need both Timeline files again.
        </DeleteMap>
      )}
    </main>
  );
}
