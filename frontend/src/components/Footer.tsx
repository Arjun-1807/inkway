"use client";

import { Suspense, use, useEffect, useRef, useState } from "react";
import { BRAND, REPO_URL } from "@/lib/brand";
import { MODES } from "@/replay/modes";
import styles from "./Footer.module.css";

/** Every way of travelling except flights, which are white. */
const INKS = MODES.slice(0, -1).map((m) => m.color);

/** Sized so the letters of the brand, in Bricolage Grotesque, run from edge to edge of a 1000 wide box. */
const LETTERS = { x: -4.5, y: 228, fontSize: 314, fontWeight: 800 };
const BOX = "0 0 1000 290";

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

function Stars({ stars }: { stars: Promise<number | null> }) {
  const count = use(stars);
  if (count === null) return null;
  return (
    <span className={styles.count}>
      <svg viewBox="0 0 24 24" aria-hidden>
        <path
          d="M12 3l2.75 5.7 6.25.85-4.55 4.35 1.1 6.2L12 17.1 6.45 20.1l1.1-6.2L3 9.55l6.25-.85z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
      {compact.format(count)}
      <span className={styles.unseen}>{count === 1 ? " star" : " stars"}</span>
    </span>
  );
}

export function Footer({ stars }: { stars: Promise<number | null> }) {
  const wordmark = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setSeen(true);
        observer.disconnect();
      },
      { threshold: 0.4 },
    );
    observer.observe(wordmark.current!);
    return () => observer.disconnect();
  }, []);

  const follow = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--x", `${e.clientX - box.left}px`);
    e.currentTarget.style.setProperty("--y", `${e.clientY - box.top}px`);
  };

  return (
    <footer className={styles.footer}>
      {/* The name as decoration: drawn like a route, with more ink under the cursor. */}
      <div ref={wordmark} className={`${styles.wordmark} ${seen ? styles.seen : ""}`} onPointerMove={follow} aria-hidden>
        <svg viewBox={BOX}>
          <defs>
            <linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1000" y2="0">
              {INKS.map((color, i) => (
                <stop key={color} offset={i / (INKS.length - 1)} stopColor={color} />
              ))}
            </linearGradient>
            <linearGradient id="ink-fade" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="290">
              <stop offset="0" stopColor="#a3b0d9" stopOpacity="0.32" />
              <stop offset="1" stopColor="#a3b0d9" stopOpacity="0.04" />
            </linearGradient>
          </defs>
          {/* Filled with the background, which hides where strokes of a letter cross */}
          <text {...LETTERS} className={styles.outline} stroke="url(#ink)">
            {BRAND}
          </text>
          <text {...LETTERS} fill="url(#ink-fade)">
            {BRAND}
          </text>
        </svg>
        <svg className={styles.spotlight} viewBox={BOX}>
          <text {...LETTERS} fill="url(#ink)">
            {BRAND}
          </text>
        </svg>
      </div>
      <div className={styles.base}>
        <p className={styles.credits}>
          City names from <a href="https://www.geonames.org">GeoNames</a> (CC BY 4.0). Map data ©{" "}
          <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors. Not affiliated with
          Google.
        </p>
        <a className={styles.star} href={REPO_URL} target="_blank" rel="noopener">
          <span className={styles.label}>
            <svg viewBox="0 0 16 16" aria-hidden>
              <path
                d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.010.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.080.58 1.230.82.72 1.21 1.870.87 2.330.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.590.82-2.15-.08-.2-.36-1.020.08-2.12 0 0 .67-.21 2.200.82.64-.18 1.32-.27 2-.27s1.360.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.100.16 1.920.08 2.120.51.56.82 1.270.82 2.15 0 3.07-1.87 3.75-3.65 3.950.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"
                fill="currentColor"
              />
            </svg>
            Star us on GitHub
          </span>
          <Suspense>
            <Stars stars={stars} />
          </Suspense>
        </a>
      </div>
    </footer>
  );
}
