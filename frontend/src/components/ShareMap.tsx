import { useEffect, useRef, useState } from "react";
import { GIF_HEIGHT, GIF_WIDTH, recordGif } from "@/replay/record";
import { MODES } from "@/replay/modes";
import type { Replay } from "@/replay/types";
import { Popup } from "./Popup";
import { useLocale } from "./useLocale";
import { useUnit } from "./useUnit";
import styles from "./Popup.module.css";

type Stage =
  | { step: "ask" }
  | { step: "making"; progress: number }
  | { step: "ready"; file: File; url: string }
  | { step: "failed" };

/** Ask first, then turn the replay into a GIF, then hand it over. Nothing is uploaded by this site. */
export function ShareMap({ replay, range, dates, only, onClose }: {
  replay: Replay;
  range: [number, number];
  /** What the chosen range is called, e.g. "Last 12 months". */
  dates: string;
  /** The one way of travelling on show, or null for all. */
  only: number | null;
  onClose: () => void;
}) {
  const locale = useLocale();
  const [unit] = useUnit();
  const studio = useRef<HTMLDivElement>(null);
  const recording = useRef<AbortController | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [stage, setStage] = useState<Stage>({ step: "ask" });
  const [shareFailed, setShareFailed] = useState(false);

  useEffect(() => () => recording.current?.abort(), []);
  const url = stage.step === "ready" ? stage.url : null;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const make = async () => {
    const { signal } = (recording.current = new AbortController());
    setStage({ step: "making", progress: 0 });
    try {
      const blob = await recordGif({
        container: studio.current!,
        replay,
        range,
        locale,
        unit,
        only,
        signal,
        onProgress: (progress) => !signal.aborted && setStage({ step: "making", progress }),
      });
      if (signal.aborted) return;
      const file = new File([blob], "my-inkway-map.gif", { type: "image/gif" });
      setStage({ step: "ready", file, url: URL.createObjectURL(file) });
    } catch {
      if (!signal.aborted) setStage({ step: "failed" });
    }
  };

  const share = async (file: File) => {
    setShareFailed(false);
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      // Closing the share sheet isn't a failure.
      if (!(e instanceof DOMException && e.name === "AbortError")) setShareFailed(true);
    }
  };

  const title = { ask: "Share this map as a GIF?", making: "Making your GIF", ready: "Your GIF is ready", failed: "The GIF didn’t work" }[stage.step];

  return (
    <Popup title={title} onClose={onClose}>
      {stage.step === "ask" && (
        <>
          <p>The GIF plays the whole animation for the dates you’ve chosen ({dates}
            {only !== null && `, ${MODES[only].label} only`}). Anyone who sees it can see:</p>
          <ul>
            <li>the routes you took and the places you stayed</li>
            <li>the dates, cities and countries</li>
            <li>patterns that can give away where you live and work</li>
          </ul>
          <p>
            It’s made in this browser, and this site doesn’t upload it. Once you send it to someone, you can’t take it
            back, and deleting your map won’t delete it.
          </p>
          <label className={styles.consent}>
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            I understand what the GIF reveals, and I want to make it.
          </label>
          <div className={styles.actions}>
            <button onClick={onClose}>Cancel</button>
            <button className={styles.main} disabled={!agreed} onClick={() => void make()}>
              Make GIF
            </button>
          </div>
        </>
      )}
      {stage.step === "making" && (
        <>
          <p>This can take a minute or two. Keep this tab open and in front.</p>
          <progress value={stage.progress} aria-label="Making your GIF" />
          <div className={styles.actions}>
            <button onClick={onClose}>Cancel</button>
          </div>
        </>
      )}
      {stage.step === "ready" && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- made here, so there's nothing to optimise */}
          <img className={styles.preview} src={stage.url} width={GIF_WIDTH} height={GIF_HEIGHT} alt="Your map, animated" />
          <p>Watch it through before you send it. It’s {(stage.file.size / 1e6).toFixed(1)} MB.</p>
          {shareFailed && <p role="alert">Your browser couldn’t share the GIF. Save it, then send it from there.</p>}
          <div className={styles.actions}>
            <button onClick={onClose}>Close</button>
            <a className={styles.main} href={stage.url} download={stage.file.name}>
              Save GIF
            </a>
            {navigator.canShare?.({ files: [stage.file] }) && (
              <button className={styles.main} onClick={() => void share(stage.file)}>
                Share GIF
              </button>
            )}
          </div>
        </>
      )}
      {stage.step === "failed" && (
        <>
          <p role="alert">Your browser couldn’t record the map. Close other tabs or choose a shorter range, then try again.</p>
          <div className={styles.actions}>
            <button onClick={onClose}>Close</button>
            <button className={styles.main} onClick={() => void make()}>
              Try again
            </button>
          </div>
        </>
      )}
      <div ref={studio} className={styles.studio} style={{ width: GIF_WIDTH, height: GIF_HEIGHT }} aria-hidden inert />
    </Popup>
  );
}
