import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { AyahAudio } from "../types/quran";
import { usePlaybackStore } from "../store/playbackStore";
import bismillahUrl from "../assets/Bismillah.mp3";

export interface UseAudioPlayerResult {
  play: () => void;
  pause: () => void;
  stop: () => void;
  nextAyah: () => void;
  prevAyah: () => void;
  nextSurah: () => void;
  prevSurah: () => void;
  seekTo: (timeSeconds: number) => void;
  setCurrentIndex: (index: number) => void;
  isBuffering: boolean;
  isBismillahPlaying: boolean;
  currentTime: number;
  duration: number;
}

export function useAudioPlayer(ayahs: AyahAudio[]): UseAudioPlayerResult {
  const currentAyahIndex = usePlaybackStore((s) => s.currentAyahIndex);
  const isPlaying = usePlaybackStore((s) => s.isPlaying);
  const isLoopingRange = usePlaybackStore((s) => s.isLoopingRange);
  const repeatEachAyah = usePlaybackStore((s) => s.repeatEachAyah);
  const pauseBetweenAyahsMs = usePlaybackStore((s) => s.pauseBetweenAyahsMs);
  const playbackRate = usePlaybackStore((s) => s.playbackRate);
  const volume = usePlaybackStore((s) => s.volume);
  const playBismillah = usePlaybackStore((s) => s.playBismillah);
  const setCurrentAyahIndex = usePlaybackStore((s) => s.setCurrentAyahIndex);
  const setIsPlaying = usePlaybackStore((s) => s.setIsPlaying);
  const storeNextSurah = usePlaybackStore((s) => s.nextSurah);
  const storePrevSurah = usePlaybackStore((s) => s.prevSurah);

  // Single persistent HTMLAudioElement for both Bismillah and ayahs so iOS Safari
  // and Apple CarPlay keep a single uninterrupted Now Playing media session lock.
  const audioRef = useRef<HTMLAudioElement | null>(null);
  if (audioRef.current == null) {
    const el = new Audio();
    el.preload = "auto";
    audioRef.current = el;
  }

  // Hidden preloader warms the browser/SW cache for the next ayah without ever calling play().
  const preloadAudioRef = useRef<HTMLAudioElement | null>(null);
  if (preloadAudioRef.current == null) {
    const el = new Audio();
    el.preload = "auto";
    el.muted = true;
    preloadAudioRef.current = el;
  }

  const isBismillahPlayingRef = useRef(false);
  const afterBismillahRef = useRef<(() => void) | null>(null);
  const isSwitchingSourceRef = useRef(false);
  const lastLoadedUrlRef = useRef<string | null>(null);
  const playRequestIdRef = useRef(0);

  const repeatCountRef = useRef(0);
  const isPausingRef = useRef(false);
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isBuffering, setIsBuffering] = useState(false);
  const [isBismillahPlaying, setIsBismillahPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Stable refs for use inside async/event callbacks — synced synchronously after every render.
  const ayahsRef = useRef(ayahs);
  const currentIndexRef = useRef(currentAyahIndex);
  const isLoopingRef = useRef(isLoopingRange);
  const repeatEachRef = useRef(repeatEachAyah);
  const pauseMsRef = useRef(pauseBetweenAyahsMs);
  const playbackRateRef = useRef(playbackRate);
  const volumeRef = useRef(volume);
  const isPlayingRef = useRef(isPlaying);
  const playBismillahRef = useRef(playBismillah);

  useLayoutEffect(() => {
    ayahsRef.current = ayahs;
    currentIndexRef.current = currentAyahIndex;
    isLoopingRef.current = isLoopingRange;
    repeatEachRef.current = repeatEachAyah;
    pauseMsRef.current = pauseBetweenAyahsMs;
    playbackRateRef.current = playbackRate;
    volumeRef.current = volume;
    isPlayingRef.current = isPlaying;
    playBismillahRef.current = playBismillah;
  });

  const clearPauseTimer = useCallback(() => {
    if (pauseTimerRef.current) {
      clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    isPausingRef.current = false;
  }, []);

  const clearBismillahState = useCallback(() => {
    isBismillahPlayingRef.current = false;
    afterBismillahRef.current = null;
    setIsBismillahPlaying(false);
  }, []);

  const safePlay = useCallback(
    (audio: HTMLAudioElement) => {
      const requestId = ++playRequestIdRef.current;
      audio.playbackRate = playbackRateRef.current;
      audio.volume = volumeRef.current;
      audio.play().catch((err: unknown) => {
        if (requestId !== playRequestIdRef.current) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setIsPlaying(false);
      });
    },
    [setIsPlaying],
  );

  const loadSourceOnAudio = useCallback(
    (url: string) => {
      const audio = audioRef.current;
      if (!audio) return;
      isSwitchingSourceRef.current = true;
      try {
        audio.src = url;
        lastLoadedUrlRef.current = url;
        audio.playbackRate = playbackRateRef.current;
        audio.volume = volumeRef.current;
      } finally {
        // Defer clearing the flag by one microtask so synchronous 'pause' events
        // fired during the src swap don't flip isPlaying to false.
        queueMicrotask(() => {
          isSwitchingSourceRef.current = false;
        });
      }
    },
    [],
  );

  const startBismillahThen = useCallback(
    (onDone: () => void) => {
      const audio = audioRef.current;
      if (!audio) {
        onDone();
        return;
      }
      isBismillahPlayingRef.current = true;
      afterBismillahRef.current = onDone;
      setIsBismillahPlaying(true);
      loadSourceOnAudio(bismillahUrl);
      safePlay(audio);
    },
    [loadSourceOnAudio, safePlay],
  );

  const preloadNextAyah = useCallback(() => {
    const preloader = preloadAudioRef.current;
    const list = ayahsRef.current;
    if (!preloader || list.length <= 1) return;
    const idx = currentIndexRef.current;
    const nextIdx =
      idx < list.length - 1 ? idx + 1 : isLoopingRef.current ? 0 : -1;
    if (nextIdx < 0) return;
    const nextUrl = list[nextIdx]?.audioUrl;
    if (!nextUrl || preloader.getAttribute("src") === nextUrl) return;
    preloader.src = nextUrl;
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  // Load the current ayah whenever currentAyahIndex or ayahs changes.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (ayahs.length === 0) {
      // During a surah/reciter switch, pause silently while keeping isPlaying intact
      // so playback resumes automatically once the new surah loads.
      playRequestIdRef.current++;
      clearPauseTimer();
      isBismillahPlayingRef.current = false;
      afterBismillahRef.current = null;
      isSwitchingSourceRef.current = true;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      lastLoadedUrlRef.current = null;
      if (preloadAudioRef.current) {
        preloadAudioRef.current.removeAttribute("src");
      }
      queueMicrotask(() => {
        isSwitchingSourceRef.current = false;
      });
      return;
    }

    const ayah = ayahs[currentAyahIndex];
    if (!ayah || !ayah.audioUrl) return;

    const wasPlaying = isPlayingRef.current && !isPausingRef.current;
    isBismillahPlayingRef.current = false;
    afterBismillahRef.current = null;

    if (lastLoadedUrlRef.current !== ayah.audioUrl) {
      loadSourceOnAudio(ayah.audioUrl);
    } else {
      audio.currentTime = 0;
    }

    if (wasPlaying) {
      safePlay(audio);
    } else {
      audio.pause();
    }

    preloadNextAyah();
  }, [
    currentAyahIndex,
    ayahs,
    clearPauseTimer,
    loadSourceOnAudio,
    preloadNextAyah,
    safePlay,
  ]);

  const advanceAyah = useCallback(() => {
    const currentAyahs = ayahsRef.current;
    if (currentAyahs.length === 0) return;
    const index = currentIndexRef.current;

    if (index >= currentAyahs.length - 1) {
      if (isLoopingRef.current) {
        repeatCountRef.current = 0;
        if (playBismillahRef.current) {
          startBismillahThen(() => {
            const firstAyah = ayahsRef.current[0];
            if (!firstAyah || !audioRef.current) return;
            if (currentIndexRef.current === 0) {
              loadSourceOnAudio(firstAyah.audioUrl);
              safePlay(audioRef.current);
            } else {
              setCurrentAyahIndex(0);
            }
          });
        } else if (currentAyahs.length === 1 && audioRef.current) {
          audioRef.current.currentTime = 0;
          if (isPlayingRef.current) safePlay(audioRef.current);
        } else {
          setCurrentAyahIndex(0);
        }
      } else {
        setIsPlaying(false);
        setCurrentAyahIndex(0);
      }
    } else {
      repeatCountRef.current = 0;
      setCurrentAyahIndex(index + 1);
    }
  }, [loadSourceOnAudio, safePlay, setCurrentAyahIndex, setIsPlaying, startBismillahThen]);

  useEffect(() => {
    const audio = audioRef.current!;

    const onEnded = () => {
      if (isBismillahPlayingRef.current) {
        const next = afterBismillahRef.current;
        clearBismillahState();
        next?.();
        return;
      }

      if (isPausingRef.current) return;

      if (repeatCountRef.current < repeatEachRef.current - 1) {
        repeatCountRef.current += 1;
        audio.currentTime = 0;
        safePlay(audio);
        return;
      }

      repeatCountRef.current = 0;
      if (pauseMsRef.current > 0) {
        isPausingRef.current = true;
        pauseTimerRef.current = setTimeout(() => {
          isPausingRef.current = false;
          pauseTimerRef.current = null;
          advanceAyah();
        }, pauseMsRef.current);
      } else {
        advanceAyah();
      }
    };

    const onLoadStart = () => {
      setCurrentTime(0);
      setDuration(0);
      setIsBismillahPlaying(isBismillahPlayingRef.current);
    };
    // Fired when the source is unloaded (surah/reciter switch): drop stale timing
    // so Media Session position state and seek controls are cleared.
    const onEmptied = () => {
      setCurrentTime(0);
      setDuration(0);
      setIsBuffering(false);
      setIsBismillahPlaying(false);
    };
    const onWaiting = () => setIsBuffering(true);
    const onCanPlay = () => setIsBuffering(false);
    const onLoadedMetadata = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    };
    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onDurationChange = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    };
    const onSeeked = () => setCurrentTime(audio.currentTime);

    // Sync external OS / CarPlay / headphone interruptions back to store state.
    const onPlaying = () => {
      setIsBuffering(false);
      if (!isPlayingRef.current) setIsPlaying(true);
    };
    const onPause = () => {
      if (
        isSwitchingSourceRef.current ||
        isPausingRef.current ||
        audio.ended
      ) {
        return;
      }
      if (isPlayingRef.current) setIsPlaying(false);
    };
    const onError = () => {
      if (isSwitchingSourceRef.current || !lastLoadedUrlRef.current) return;
      setIsBuffering(false);
      if (isBismillahPlayingRef.current) {
        const next = afterBismillahRef.current;
        clearBismillahState();
        next?.();
        return;
      }
      setIsPlaying(false);
    };

    audio.addEventListener("ended", onEnded);
    audio.addEventListener("loadstart", onLoadStart);
    audio.addEventListener("emptied", onEmptied);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("canplay", onCanPlay);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("durationchange", onDurationChange);
    audio.addEventListener("seeked", onSeeked);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("error", onError);

    return () => {
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("loadstart", onLoadStart);
      audio.removeEventListener("emptied", onEmptied);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("canplay", onCanPlay);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("durationchange", onDurationChange);
      audio.removeEventListener("seeked", onSeeked);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("error", onError);
    };
  }, [advanceAyah, clearBismillahState, safePlay, setIsPlaying]);

  useEffect(() => {
    const audio = audioRef.current;
    const preloader = preloadAudioRef.current;
    const requestIdRef = playRequestIdRef;
    return () => {
      clearPauseTimer();
      requestIdRef.current++;
      if (audio) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      }
      if (preloader) {
        preloader.removeAttribute("src");
      }
    };
  }, [clearPauseTimer]);

  const play = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || ayahsRef.current.length === 0) return;
    const ayah = ayahsRef.current[currentIndexRef.current];
    if (!ayah || !ayah.audioUrl) return;

    clearPauseTimer();
    setIsPlaying(true);

    // Resume mid-Bismillah without restarting it.
    if (isBismillahPlayingRef.current && lastLoadedUrlRef.current === bismillahUrl) {
      safePlay(audio);
      return;
    }

    if (
      currentIndexRef.current === 0 &&
      playBismillahRef.current &&
      audio.currentTime === 0
    ) {
      startBismillahThen(() => {
        const firstAyah = ayahsRef.current[0];
        if (!firstAyah || !audioRef.current) return;
        loadSourceOnAudio(firstAyah.audioUrl);
        safePlay(audioRef.current);
      });
      return;
    }

    if (lastLoadedUrlRef.current !== ayah.audioUrl) {
      loadSourceOnAudio(ayah.audioUrl);
    }
    safePlay(audio);
  }, [clearPauseTimer, loadSourceOnAudio, safePlay, setIsPlaying, startBismillahThen]);

  const pause = useCallback(() => {
    playRequestIdRef.current++;
    clearPauseTimer();
    audioRef.current?.pause();
    setIsPlaying(false);
  }, [clearPauseTimer, setIsPlaying]);

  const stop = useCallback(() => {
    playRequestIdRef.current++;
    clearPauseTimer();
    clearBismillahState();
    const audio = audioRef.current;
    if (audio) {
      isSwitchingSourceRef.current = true;
      audio.pause();
      audio.currentTime = 0;
      queueMicrotask(() => {
        isSwitchingSourceRef.current = false;
      });
    }
    repeatCountRef.current = 0;
    setCurrentTime(0);
    setIsPlaying(false);
    setCurrentAyahIndex(0);
  }, [clearBismillahState, clearPauseTimer, setCurrentAyahIndex, setIsPlaying]);

  // Replay the given ayah from the start, reloading the source if the element
  // currently holds something else (e.g. the Bismillah clip).
  const restartAyah = useCallback(
    (url: string) => {
      const audio = audioRef.current;
      if (!audio) return;
      if (lastLoadedUrlRef.current !== url) {
        loadSourceOnAudio(url);
      } else {
        audio.currentTime = 0;
      }
      setCurrentTime(0);
      if (isPlayingRef.current) safePlay(audio);
    },
    [loadSourceOnAudio, safePlay],
  );

  const nextAyah = useCallback(() => {
    const list = ayahsRef.current;
    if (list.length === 0) return;
    clearPauseTimer();
    clearBismillahState();
    repeatCountRef.current = 0;

    const index = currentIndexRef.current;
    if (index >= list.length - 1) {
      if (isLoopingRef.current) {
        if (list.length === 1 && audioRef.current) {
          restartAyah(list[0].audioUrl);
        } else {
          setCurrentAyahIndex(0);
        }
      } else {
        setIsPlaying(false);
        setCurrentAyahIndex(0);
      }
    } else {
      setCurrentAyahIndex(index + 1);
    }
  }, [clearBismillahState, clearPauseTimer, restartAyah, setCurrentAyahIndex, setIsPlaying]);

  const prevAyah = useCallback(() => {
    const list = ayahsRef.current;
    if (list.length === 0) return;
    clearPauseTimer();
    clearBismillahState();
    repeatCountRef.current = 0;

    const index = currentIndexRef.current;
    if (index > 0) {
      setCurrentAyahIndex(index - 1);
    } else if (isLoopingRef.current && list.length > 1) {
      setCurrentAyahIndex(list.length - 1);
    } else if (audioRef.current) {
      restartAyah(list[index].audioUrl);
    }
  }, [clearBismillahState, clearPauseTimer, restartAyah, setCurrentAyahIndex]);

  const nextSurah = useCallback(() => {
    playRequestIdRef.current++;
    clearPauseTimer();
    clearBismillahState();
    repeatCountRef.current = 0;
    storeNextSurah({ preservePlaying: isPlayingRef.current });
  }, [clearBismillahState, clearPauseTimer, storeNextSurah]);

  const prevSurah = useCallback(() => {
    playRequestIdRef.current++;
    clearPauseTimer();
    clearBismillahState();
    repeatCountRef.current = 0;
    storePrevSurah({ preservePlaying: isPlayingRef.current });
  }, [clearBismillahState, clearPauseTimer, storePrevSurah]);

  const seekTo = useCallback((timeSeconds: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(timeSeconds) || !Number.isFinite(audio.duration) || audio.duration <= 0) {
      return;
    }
    const clamped = Math.min(Math.max(0, timeSeconds), audio.duration);
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const setCurrentIndex = useCallback(
    (index: number) => {
      clearPauseTimer();
      clearBismillahState();
      repeatCountRef.current = 0;
      setCurrentAyahIndex(index);
    },
    [clearBismillahState, clearPauseTimer, setCurrentAyahIndex],
  );

  return useMemo(
    () => ({
      play,
      pause,
      stop,
      nextAyah,
      prevAyah,
      nextSurah,
      prevSurah,
      seekTo,
      setCurrentIndex,
      isBuffering,
      isBismillahPlaying,
      currentTime,
      duration,
    }),
    [
      play,
      pause,
      stop,
      nextAyah,
      prevAyah,
      nextSurah,
      prevSurah,
      seekTo,
      setCurrentIndex,
      isBuffering,
      isBismillahPlaying,
      currentTime,
      duration,
    ],
  );
}
