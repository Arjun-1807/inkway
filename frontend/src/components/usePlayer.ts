import { useEffect, useRef, useState, type RefObject } from "react";
import type { Viewport } from "@/replay/camera";
import { Player, type Frame } from "@/replay/player";
import type { Replay } from "@/replay/types";

interface Options {
  range?: [number, number];
  interactive: boolean;
  padding: () => Viewport["padding"];
}

/** Mount a player in `container` for as long as `replay` stays the same. */
export function usePlayer(container: RefObject<HTMLElement | null>, replay: Replay | null, options: Options) {
  const [player, setPlayer] = useState<Player | null>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    if (!replay || !container.current) return;
    const next = new Player({
      container: container.current,
      replay,
      range: latest.current.range,
      interactive: latest.current.interactive,
      padding: () => latest.current.padding(),
      onFrame: setFrame,
      onError: setError,
    });
    let mounted = true;
    void next.start().then(() => {
      if (mounted) setPlayer(next);
    });
    return () => {
      mounted = false;
      next.destroy();
      setPlayer(null);
    };
  }, [container, replay]);

  return { player, frame, error };
}
