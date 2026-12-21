import { useEffect, useLayoutEffect, useRef } from "react";
import { usePlaybackStore } from "../store/playbackStore";
import type { UseAudioPlayerResult } from "./useAudioPlayer";

export function useKeyboardShortcuts(
  player: UseAudioPlayerResult,
  totalAyahs: number,
) {
  const playerRef = useRef(player);
  const totalAyahsRef = useRef(totalAyahs);

  useLayoutEffect(() => {
    playerRef.current = player;
    totalAyahsRef.current = totalAyahs;
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // prevent keyboard shortcuts when focused on input, select, or textarea elements
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

      const { isPlaying } = usePlaybackStore.getState();

      // with no ayahs loaded only allow cancelling (pausing) active playback
      if (totalAyahsRef.current === 0) {
        if (e.code === "Space" && isPlaying) {
          e.preventDefault();
          playerRef.current.pause();
        }
        return;
      }

      // space: play/pause toggle
      if (e.code === "Space") {
        e.preventDefault();
        if (!isPlaying) {
          playerRef.current.play();
        } else {
          playerRef.current.pause();
        }
      } else if (e.code === "ArrowRight") {
        // right arrow: next ayah
        e.preventDefault();
        playerRef.current.nextAyah();
      } else if (e.code === "ArrowLeft") {
        // left arrow: previous ayah
        e.preventDefault();
        playerRef.current.prevAyah();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);
}
