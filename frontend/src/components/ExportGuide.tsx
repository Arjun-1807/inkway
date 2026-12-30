"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { Phone } from "./phone/Phone";
import { guide, PLATFORMS, START, type PlatformId } from "./phone/script";
import { useReducedMotion } from "./useLocale";
import styles from "./ExportGuide.module.css";

/** How to export a Timeline, with a phone doing each step alongside. */
export function ExportGuide({ phone }: {
  /** Whose steps to show first. */
  phone: PlatformId;
}) {
  const [state, dispatch] = useReducer(guide, { ...START, platform: phone });
  const [visible, setVisible] = useState(false);
  const tabs = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const playing = state.playing ?? !reducedMotion;
  const { platform, index, run } = state;
  const { frames } = PLATFORMS.find((p) => p.id === platform)!;

  // Nobody should scroll down to find the phone already on step three.
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.35 });
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !visible) return;
    const timer = setTimeout(() => dispatch({ type: "tick" }), frames[index].ms);
    return () => clearTimeout(timer);
  }, [playing, visible, frames, index, run]);

  const onTabKey = (e: React.KeyboardEvent) => {
    const at = PLATFORMS.findIndex((p) => p.id === platform);
    const last = PLATFORMS.length - 1;
    const moves: Record<string, number> = {
      ArrowRight: at === last ? 0 : at + 1,
      ArrowLeft: at === 0 ? last : at - 1,
      Home: 0,
      End: last,
    };
    if (!(e.key in moves)) return;
    e.preventDefault();
    dispatch({ type: "platform", id: PLATFORMS[moves[e.key]].id });
    tabs.current?.querySelectorAll<HTMLElement>("[role=tab]")[moves[e.key]].focus();
  };

  return (
    <div className={styles.guide}>
      <div>
        <div ref={tabs} className={styles.tabs} role="tablist" aria-label="Your phone" onKeyDown={onTabKey}>
          {PLATFORMS.map(({ id, label }) => (
            <button
              key={id}
              id={`tab-${id}`}
              role="tab"
              aria-selected={id === platform}
              aria-controls={`steps-${id}`}
              tabIndex={id === platform ? 0 : -1}
              onClick={() => dispatch({ type: "platform", id })}
            >
              {label}
            </button>
          ))}
        </div>
        {PLATFORMS.map(({ id, steps }) => {
          const current = id === platform ? frames[index].step : 0;
          return (
            <div key={id} id={`steps-${id}`} role="tabpanel" aria-labelledby={`tab-${id}`} hidden={id !== platform}>
              <ol className={styles.steps}>
                {steps.map((text, step) => (
                  <li key={text} data-done={step < current || undefined} aria-current={step === current ? "step" : undefined}>
                    <button onClick={() => dispatch({ type: "step", step, playing })}>{text}</button>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>
      <div ref={stage} className={styles.stage}>
        <Phone key={platform} platform={platform} frames={frames} index={index} run={run} />
        <button className={styles.play} onClick={() => dispatch({ type: "play", playing: !playing })}>
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d={playing ? "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" : "M8 4.8v14.4L19.5 12z"} fill="currentColor" />
          </svg>
          {playing ? "Pause" : "Play"}
          <span className={styles.hidden}> the demonstration</span>
        </button>
      </div>
    </div>
  );
}
