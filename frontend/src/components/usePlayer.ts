import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { Viewport } from "@/replay/camera";
import type { Playback, PlaybackFrame, PlaybackOptions } from "@/replay/playback";
import { Player, type Frame } from "@/replay/player";
import type { Replay } from "@/replay/types";

interface Options {
  range?: [number, number];
  interactive: boolean;
  padding: () => Viewport["padding"];
}

/** Mount whatever `create` makes in `container`, for as long as `create` stays the same. */
export function usePlayback<P extends Playback<F>, F extends PlaybackFrame>(
  container: RefObject<HTMLElement | null>,
  create: ((shared: PlaybackOptions<F>) => P) | null,
  options: Omit<Options, "range">,
) {
  const [player, setPlayer] = useState<P | null>(null);
  const [frame, setFrame] = useState<F | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    if (!create || !container.current) return;
    const next = create({
      container: container.current,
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
  }, [container, create]);

  return { player, frame, error };
}

/** Mount a player in `container` for as long as `replay` stays the same. */
export function usePlayer(container: RefObject<HTMLElement | null>, replay: Replay | null, { range, ...options }: Options) {
  const from = range?.[0];
  const to = range?.[1];
  const create = useCallback(
    (shared: PlaybackOptions<Frame>) =>
      new Player({ ...shared, replay: replay!, range: from === undefined || to === undefined ? undefined : [from, to] }),
    [replay, from, to],
  );
  return usePlayback(container, replay ? create : null, options);
}
