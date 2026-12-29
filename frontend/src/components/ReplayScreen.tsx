"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ranges } from "@/lib/format";
import { deleteReplay, loadReplay, loadSample } from "@/lib/store";
import type { Replay } from "@/replay/types";
import { DeleteMap } from "./DeleteMap";
import { HomeLink } from "./HomeLink";
import { Hud } from "./Hud";
import { ShareMap } from "./ShareMap";
import { Sign } from "./Sign";
import { SPEEDS, Transport } from "./Transport";
import { usePlayer } from "./usePlayer";
import { useShortcuts } from "./useShortcuts";
import styles from "./ReplayScreen.module.css";

type Loaded = { state: "loading" } | { state: "missing" } | { state: "ready"; replay: Replay };

export function ReplayScreen() {
  const sample = useSearchParams().has("sample");
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });

  useEffect(() => {
    let stale = false;
    (sample ? loadSample() : loadReplay())
      .catch(() => null)
      .then((replay) => {
        if (!stale) setLoaded(replay ? { state: "ready", replay } : { state: "missing" });
      });
    return () => {
      stale = true;
    };
  }, [sample]);

  if (loaded.state === "loading") return <LoadingScreen />;
  if (loaded.state === "missing") {
    return (
      <main className={`${styles.screen} ${styles.center}`}>
        <HomeLink onMap />
        <Sign className={styles.message}>
          <h1>No map here yet</h1>
          <p>Maps are kept only in the browser that made them. Upload your Timeline file to draw one.</p>
          <Link href="/" className={styles.plate}>
            Upload a file
          </Link>
        </Sign>
      </main>
    );
  }
  return <Stage replay={loaded.replay} sample={sample} />;
}

/** An empty map, with a way out if it never fills. */
export function LoadingScreen() {
  return (
    <main className={styles.screen}>
      <div className={styles.stage}>
        <HomeLink onMap />
      </div>
    </main>
  );
}

function Stage({ replay, sample }: { replay: Replay; sample: boolean }) {
  const router = useRouter();
  const container = useRef<HTMLDivElement>(null);
  const options = useMemo(() => ranges(replay), [replay]);
  const [range, setRange] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [portrait, setPortrait] = useState(false);
  const [clean, setClean] = useState(false);
  const [popup, setPopup] = useState<"share" | "delete" | null>(null);

  const padding = useCallback(() => {
    const narrow = (container.current?.clientWidth ?? window.innerWidth) < 700;
    if (narrow) return { top: 150, right: 20, bottom: clean ? 205 : 310, left: 20 };
    return { top: 50, right: 60, bottom: clean ? 50 : 130, left: 330 };
  }, [clean]);

  const first = options[0];
  const { player, frame, error } = usePlayer(container, replay, {
    range: [first.from, first.to],
    interactive: true,
    padding,
  });

  useEffect(() => player?.redraw(), [player, clean, portrait]);

  const changeSpeed = useCallback(() => {
    if (!player) return;
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    player.setSpeed(next);
    setSpeed(next);
  }, [player, speed]);

  useShortcuts(popup ? null : player, {
    onSpeed: changeSpeed,
    onClean: setClean,
    onPortrait: useCallback(() => setPortrait((v) => !v), []),
  });

  const open = (name: "share" | "delete") => {
    player?.pause();
    setPopup(name);
  };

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
            <Hud model={player.model} frame={frame} clean={clean} onOnly={(mode) => player.setOnly(mode)} />
            {frame.ended && !clean && (
              <button className={styles.share} onClick={() => open("share")} aria-label="Share this map" title="Share this map">
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path
                    d="M12 15V4M8 7.5l4-4 4 4M8 10.5H5.5V20h13v-9.5H16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            )}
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
                onPortrait={() => setPortrait((v) => !v)}
                onClean={() => {
                  setClean(true);
                  player.play();
                }}
                onDelete={sample ? undefined : () => open("delete")}
              />
            )}
          </>
        )}
      </div>
      {popup === "share" && (
        <ShareMap
          replay={replay}
          range={[options[range].from, options[range].to]}
          dates={options[range].label}
          only={frame?.only ?? null}
          onClose={() => setPopup(null)}
        />
      )}
      {popup === "delete" && (
        <DeleteMap remove={deleteReplay} onDeleted={() => router.replace("/")} onClose={() => setPopup(null)}>
          To see it again, you’d have to upload your Timeline file again. GIFs you’ve already saved or shared aren’t
          affected.
        </DeleteMap>
      )}
    </main>
  );
}
