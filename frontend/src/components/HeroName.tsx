"use client";

import { useEffect, useRef } from "react";
import { BRAND } from "@/lib/brand";
import { measure, play, script } from "@/lib/ink";
import { HERO } from "@/lib/lettering";
import { prefersReducedMotion } from "./useLocale";
import styles from "./HeroName.module.css";

/** Wide enough to uncover the whole width of a letter's line. */
const PEN_WIDTH = 120;
/** Hides a stroke completely: at 1 its round end could still show as a dot. */
const HIDDEN = 1.02;

/** The name, written by a map pin when the page opens. */
export function HeroName() {
  const pin = useRef<SVGGElement>(null);
  const strokes = useRef<SVGGElement>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const lines = [...strokes.current!.children] as SVGPathElement[];
    // The round end of a line reaches past the pin, so each starts that much behind and catches up.
    const lags = HERO.strokes.map((d) => PEN_WIDTH / 2 / measure(d).length);
    const { duration, at } = script(HERO.strokes);
    return play(duration, (ms) => {
      const { x, y, opacity, drawn } = at(ms);
      pin.current!.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      pin.current!.setAttribute("opacity", opacity.toFixed(3));
      lines.forEach((line, i) => {
        const shown = drawn[i] * (1 + lags[i]) - lags[i];
        line.style.strokeDashoffset = String(shown > 0 ? 1 - shown : HIDDEN);
      });
    });
  }, []);

  return (
    <svg className={styles.name} viewBox={`0 0 ${HERO.width} ${HERO.height}`} role="img" aria-label={BRAND}>
      <mask id="written" maskUnits="userSpaceOnUse" x={-100} y={-100} width={HERO.width + 200} height={HERO.height + 200}>
        <g ref={strokes} className={styles.strokes} fill="none" stroke="#fff" strokeWidth={PEN_WIDTH}>
          {HERO.strokes.map((d) => (
            <path key={d} d={d} pathLength={1} />
          ))}
        </g>
      </mask>
      <path d={HERO.letters} fill="currentColor" mask="url(#written)" />
      <g ref={pin} opacity={0}>
        <path d="M0 0C-18 -78 -98 -122 -98 -204A98 98 0 0 1 98 -204C98 -122 18 -78 0 0z" fill="#ffc53d" />
        <circle cy={-204} r={40} fill="#0c1430" />
      </g>
    </svg>
  );
}
