import { useEffect } from "react";
import type { Playback, PlaybackFrame } from "@/replay/playback";

/** Keyboard controls for a map. Pass null while something else, like a popup, has the keyboard. */
export function useShortcuts<F extends PlaybackFrame>(
  player: Playback<F> | null,
  { onSpeed, onClean, onPortrait }: {
    onSpeed: () => void;
    onClean: (change: (clean: boolean) => boolean) => void;
    onPortrait: () => void;
  },
) {
  useEffect(() => {
    if (!player) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target.closest("select, input")) return;
      switch (e.key) {
        case " ":
          // Space on a focused button should press that button.
          if (target.closest("button, a")) return;
          e.preventDefault();
          player.toggle();
          break;
        case "ArrowRight":
        case "ArrowLeft":
          if (target.closest("[role=slider]")) return;
          player.seek(player.position + ((e.key === "ArrowRight" ? 1 : -1) * player.duration) / 52);
          break;
        case "s":
          onSpeed();
          break;
        case "h":
          onClean((v) => !v);
          break;
        case "r":
          onPortrait();
          break;
        case "Escape":
          onClean(() => false);
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [player, onSpeed, onClean, onPortrait]);
}
