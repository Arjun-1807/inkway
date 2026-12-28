import Link from "next/link";
import { useMemo, useRef } from "react";
import { formatDate, type Range } from "@/lib/format";
import type { Playback, PlaybackFrame } from "@/replay/playback";
import { useLocale } from "./useLocale";
import styles from "./Transport.module.css";

/** The parts of a player that the bar uses, whoever is on the map. */
type Controls = Pick<Playback, "model" | "duration" | "toggle" | "follow" | "seek">;

export const SPEEDS = [1, 2, 4, 0.5];

export function Transport({ player, frame, speed, portrait, ranges, range, onRange, onSpeed, onPortrait, onClean, onDelete, onNew, newLabel = "New map" }: {
  player: Controls;
  frame: PlaybackFrame;
  speed: number;
  portrait: boolean;
  ranges: Range[];
  range: number;
  onRange: (index: number) => void;
  onSpeed: () => void;
  onPortrait: () => void;
  onClean: () => void;
  /** Left out for the sample, which isn't the visitor's to delete. */
  onDelete?: () => void;
  /** Left out, "New map" goes to the landing page. */
  onNew?: () => void;
  newLabel?: string;
}) {
  const locale = useLocale();
  const playLabel = frame.playing ? "Pause" : frame.ended ? "Play again" : "Play";
  return (
    <div className={styles.bar}>
      <button className={styles.play} onClick={() => player.toggle()} aria-label={playLabel} title={`${playLabel} (space)`}>
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d={frame.playing ? "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" : "M8 4.8v14.4L19.5 12z"} fill="currentColor" />
        </svg>
      </button>
      <Track player={player} frame={frame} locale={locale} />
      <div className={styles.buttons}>
        {!frame.following && <button onClick={() => player.follow()}>Follow</button>}
        {ranges.length > 1 && (
          <select aria-label="Dates to show" value={range} onChange={(e) => onRange(Number(e.target.value))}>
            {ranges.map((r, i) => (
              <option key={r.label} value={i}>
                {r.label}
              </option>
            ))}
          </select>
        )}
        <button onClick={onSpeed} title="Playback speed (S)" aria-label={`Speed ${speed} times`}>
          {speed}×
        </button>
        <button onClick={onPortrait} aria-pressed={portrait} className={styles.wideOnly} title="Tall frame for phone videos (R)">
          Tall
        </button>
        <button onClick={onClean} title="Hide the controls to record your screen (H)">
          Hide controls
        </button>
        {onDelete && <button onClick={onDelete}>Delete map</button>}
        {onNew ? <button onClick={onNew}>{newLabel}</button> : <Link href="/">New map</Link>}
      </div>
    </div>
  );
}

function Track({ player, frame, locale }: { player: Controls; frame: PlaybackFrame; locale: string }) {
  const track = useRef<HTMLDivElement>(null);
  const { model } = player;
  const months = useMemo(() => monthTicks(player), [player, model]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = player.duration / 52;

  const seekTo = (clientX: number) => {
    const box = track.current!.getBoundingClientRect();
    player.seek(((clientX - box.left) / box.width) * player.duration);
  };

  return (
    <div
      ref={track}
      className={styles.track}
      role="slider"
      tabIndex={0}
      aria-label="Date"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(frame.progress * 100)}
      aria-valuetext={formatDate(frame.date, locale, { dateStyle: "long" })}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        seekTo(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) seekTo(e.clientX);
      }}
      onKeyDown={(e) => {
        const moves: Record<string, number> = {
          ArrowRight: frame.seconds + step,
          ArrowUp: frame.seconds + step,
          ArrowLeft: frame.seconds - step,
          ArrowDown: frame.seconds - step,
          Home: 0,
          End: player.duration,
        };
        if (!(e.key in moves)) return;
        e.preventDefault();
        player.seek(moves[e.key]);
      }}
    >
      <div className={styles.rail}>
        <div style={{ width: `${frame.progress * 100}%` }} />
      </div>
      <div className={styles.knob} style={{ left: `${frame.progress * 100}%` }} />
      {months.map((m) => (
        <span key={m.at} style={{ left: `${m.at * 100}%` }}>
          {formatDate(m.date, locale, m.date.getUTCMonth() === 0 ? { year: "numeric" } : { month: "short" })}
        </span>
      ))}
    </div>
  );
}

/** Month starts along the track, thinned until the labels fit. */
function monthTicks({ model, duration }: Controls): { at: number; date: Date }[] {
  const ticks: { at: number; date: Date }[] = [];
  const first = model.localDate(model.from);
  const last = model.localDate(model.to);
  const shift = first.getTime() / 1000 - model.from;
  for (let m = 1; ; m++) {
    const date = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + m, 1));
    if (date > last) break;
    ticks.push({ at: model.clock.toPlay(date.getTime() / 1000 - shift) / duration, date });
  }
  const years = ticks.length > 30;
  const shown = years ? ticks.filter((t) => t.date.getUTCMonth() === 0) : ticks;
  let previous = -1;
  return shown.filter(({ at }) => {
    if (at - previous < 0.06 || at > 0.98) return false;
    previous = at;
    return true;
  });
}
