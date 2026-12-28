"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ranges } from "@/lib/format";
import { deletePair, loadPair, loadSamplePair, type Pair } from "@/lib/store";
import { DuoPlayer, type DuoFrame } from "@/replay/duo";
import type { PlaybackOptions } from "@/replay/playback";
import { align } from "@/replay/together";
import { DeleteMap } from "./DeleteMap";
import { DuoHud } from "./DuoHud";
import { Sign } from "./Sign";
import { TogetherSetup } from "./TogetherSetup";
import { SPEEDS, Transport } from "./Transport";
import { usePlayback } from "./usePlayer";
import { useShortcuts } from "./useShortcuts";
import styles from "./ReplayScreen.module.css";

type Loaded = { state: "loading" } | { state: "setup" } | { state: "ready"; pair: Pair };

export function TogetherScreen() {
  const router = useRouter();
  const sample = useSearchParams().has("sample");
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });

  useEffect(() => {
    let stale = false;
    (sample ? loadSamplePair() : loadPair())
      .catch(() => null)
      .then((pair) => {
        if (!stale) setLoaded(pair ? { state: "ready", pair } : { state: "setup" });
      });
    return () => {
      stale = true;
    };
  }, [sample]);

  if (loaded.state === "loading") return <main className={styles.screen} />;
  if (loaded.state === "setup") return <TogetherSetup onReady={(pair) => setLoaded({ state: "ready", pair })} />;
  return (
    <Stage
      pair={loaded.pair}
      sample={sample}
      onNew={() => {
        setLoaded({ state: "setup" });
        if (sample) router.replace("/together");
      }}
    />
  );
}

function Stage({ pair, sample, onNew }: { pair: Pair; sample: boolean; onNew: () => void }) {
  const container = useRef<HTMLDivElement>(null);
  // The form turns away pairs with no dates in common, so a saved pair always lines up.
  const replays = useMemo(() => align(pair[0].replay, pair[1].replay), [pair]);
  const options = useMemo(() => (replays ? ranges(replays[0]) : []), [replays]);
  const [range, setRange] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [portrait, setPortrait] = useState(false);
  const [clean, setClean] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const padding = useCallback(() => {
    const narrow = (container.current?.clientWidth ?? window.innerWidth) < 700;
    if (narrow) {
      // The ending takes up the top half: see .ending in DuoHud.module.css.
      const closingTop = clean ? undefined : (container.current?.clientHeight ?? window.innerHeight) * 0.42 + 30;
      return { top: 190, right: 20, bottom: clean ? 130 : 235, left: 20, closingTop };
    }
    return { top: 50, right: 60, bottom: clean ? 50 : 130, left: 370 };
  }, [clean]);

  const create = useMemo(
    () =>
      replays &&
      ((shared: PlaybackOptions<DuoFrame>) =>
        new DuoPlayer({ ...shared, replays, range: [options[0].from, options[0].to] })),
    [replays, options],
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
        {error && (
          <div className={styles.center}>
            <Sign tone="warning" className={styles.message} role="alert">
              <p>{error}</p>
            </Sign>
          </div>
        )}
        {player && frame && !error && (
          <>
            <DuoHud
              names={[pair[0].name, pair[1].name]}
              player={player}
              frame={frame}
              clean={clean}
            />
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
                  sample
                    ? undefined
                    : () => {
                        player.pause();
                        setDeleting(true);
                      }
                }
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
