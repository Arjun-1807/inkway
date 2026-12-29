"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { loadSample } from "@/lib/store";
import type { Replay } from "@/replay/types";
import { prefersReducedMotion } from "./useLocale";
import { usePlayer } from "./usePlayer";
import styles from "./Landing.module.css";

/** The product itself, running on made-up data behind the landing page. */
export function DemoMap({ panel }: {
  /** What sits on top of the map. On narrow screens the map is fitted in above it. */
  panel: RefObject<HTMLElement | null>;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [replay, setReplay] = useState<Replay | null>(null);
  useEffect(() => {
    // Decoration only: if the sample fails to load, the page still works without it.
    loadSample().then(setReplay, () => {});
  }, []);

  const padding = useCallback(() => {
    if (window.innerWidth >= 900) return { top: 40, right: 40, bottom: 40, left: 560 };
    const above = Math.max(panel.current?.offsetTop ?? 0, 120);
    return { top: 16, right: 16, bottom: (container.current?.clientHeight ?? window.innerHeight) - above, left: 16 };
  }, [panel]);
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

  // The panel grows when there's a saved map to offer, or a problem to report.
  useEffect(() => {
    if (!player) return;
    const observer = new ResizeObserver(() => player.redraw());
    observer.observe(panel.current!);
    return () => observer.disconnect();
  }, [player, panel]);

  return <div ref={container} className={styles.map} aria-hidden />;
}
