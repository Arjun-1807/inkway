"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { loadSample } from "@/lib/store";
import type { Replay } from "@/replay/types";
import { prefersReducedMotion } from "./useLocale";
import { usePlayer } from "./usePlayer";
import styles from "./Landing.module.css";

/** The product itself, running on made-up data behind the landing page. */
export function DemoMap() {
  const container = useRef<HTMLDivElement>(null);
  const [replay, setReplay] = useState<Replay | null>(null);
  useEffect(() => {
    // Decoration only: if the sample fails to load, the page still works without it.
    loadSample().then(setReplay, () => {});
  }, []);

  const padding = useCallback(() => {
    const { innerWidth: w, innerHeight: h } = window;
    return w >= 900
      ? { top: 40, right: 40, bottom: 40, left: 560 }
      : { top: 16, right: 16, bottom: h * 0.62, left: 16 };
  }, []);
  const { player } = usePlayer(container, replay, { interactive: false, padding });

  useEffect(() => {
    if (!player) return;
    if (prefersReducedMotion()) {
      player.seek(player.duration);
      return;
    }
    player.setLoop(true);
    player.play();
  }, [player]);

  return <div ref={container} className={styles.map} aria-hidden />;
}
