import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { AyahAudio } from "../types/quran";
import { usePlaybackStore } from "../store/playbackStore";
import bismillahUrl from "../assets/Bismillah.mp3";

export interface UseAudioPlayerOptions {
  isLoading?: boolean;
  loadError?: string | null;
}

export interface UseAudioPlayerResult {
  play: () => void;
  pause: () => void;
  stop: () => void;
  nextAyah: () => void;
  prevAyah: () => void;
  nextSurah: () => void;
  prevSurah: () => void;
  seekTo: (timeSeconds: number, fastSeek?: boolean) => void;
  setCurrentIndex: (index: number) => void;
  getPositionState: () => MediaPositionState | null;
  positionSyncNonce: number;
  hasActiveTrack: boolean;
  isBuffering: boolean;
  isBismillahPlaying: boolean;
  currentTime: number;
  duration: number;
}

export function useAudioPlayer(
  ayahs: AyahAudio[],
  options?: UseAudioPlayerOptions,
): UseAudioPlayerResult {
  const isLoading = options?.isLoading ?? false;
  const loadError = options?.loadError ?? null;

  const currentAyahIndex = usePlaybackStore((s) => s.currentAyahIndex);
  const isPlaying = usePlaybackStore((s) => s.isPlaying);
  const playbackRate = usePlaybackStore((s) => s.playbackRate);
  const volume = usePlaybackStore((s) => s.volume);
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
  const expectedPauseCountRef = useRef(0);
  const isWaitingForAyahsRef = useRef(false);
  const lastLoadedUrlRef = useRef<string | null>(null);
  const playRequestIdRef = useRef(0);
  const activatedByNavRef = useRef<{
    ayahs: AyahAudio[];
    index: number;
    url: string;
  } | null>(null);

  const repeatCountRef = useRef(0);
  const isPausingRef = useRef(false);
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isBuffering, setIsBuffering] = useState(false);
  const [isBismillahPlaying, setIsBismillahPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [positionSyncNonce, setPositionSyncNonce] = useState(0);

  // Always keep ayahsRef aligned synchronously after render; store fields are read
  // live via usePlaybackStore.getState() inside callbacks and DOM listeners.
  const ayahsRef = useRef(ayahs);
  useLayoutEffect(() => {
    ayahsRef.current = ayahs;
  });

  const bumpPositionSync = useCallback(() => {
    setPositionSyncNonce((n) => n + 1);
  }, []);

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

  // Track internal pause() calls with a counter instead of a microtask flag:
  // browsers queue the "pause" event as a macrotask after microtasks drain.
  const pauseAudioInternally = useCallback((audio: HTMLAudioElement) => {
    if (!audio.paused) {
      expectedPauseCountRef.current += 1;
    }
    audio.pause();
  }, []);

  const safePlay = useCallback(
    (audio: HTMLAudioElement) => {
      const requestId = ++playRequestIdRef.current;
      const state = usePlaybackStore.getState();
      audio.playbackRate = state.playbackRate;
      audio.volume = state.volume;
      if (audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
        setIsBuffering(true);
      }
      const playPromise = audio.play();
      if (!playPromise || typeof playPromise.then !== "function") {
        return;
      }
      playPromise
        .then(() => {
          if (requestId !== playRequestIdRef.current) {
            if (!usePlaybackStore.getState().isPlaying) {
              pauseAudioInternally(audio);
            }
            return;
          }
          setIsBuffering(false);
          bumpPositionSync();
        })
        .catch((err: unknown) => {
          if (requestId !== playRequestIdRef.current) return;
          const errName = (err as { name?: string } | null)?.name;
          if (errName === "AbortError") return;
          setIsBuffering(false);
          setIsPlaying(false);
          bumpPositionSync();
        });
    },
    [bumpPositionSync, pauseAudioInternally, setIsPlaying],
  );

  const loadSourceOnAudio = useCallback((url: string) => {
    const audio = audioRef.current;
    if (!audio) return;
    const state = usePlaybackStore.getState();
    isWaitingForAyahsRef.current = false;
    if (lastLoadedUrlRef.current !== url || !audio.getAttribute("src")) {
      audio.src = url;
      lastLoadedUrlRef.current = url;
    }
    audio.playbackRate = state.playbackRate;
    audio.volume = state.volume;
  }, []);

  const preloadNextAyah = useCallback((currentIndex: number) => {
    const preloader = preloadAudioRef.current;
    const list = ayahsRef.current;
    if (!preloader || list.length <= 1) return;
    const { isLoopingRange } = usePlaybackStore.getState();
    const nextIdx =
      currentIndex < list.length - 1 ? currentIndex + 1 : isLoopingRange ? 0 : -1;
    if (nextIdx < 0) return;
    const nextUrl = list[nextIdx]?.audioUrl;
    if (!nextUrl || preloader.getAttribute("src") === nextUrl) return;
    preloader.src = nextUrl;
  }, []);

  // Activate an ayah synchronously within the caller's turn so iOS Safari and
  // CarPlay MediaSession handlers keep their user-gesture activation token.
  const activateAyah = useCallback(
    (
      list: AyahAudio[],
      index: number,
      shouldPlay: boolean,
      forceRestart = false,
    ) => {
      const audio = audioRef.current;
      const ayah = list[index];
      if (!audio || !ayah || !ayah.audioUrl) return;

      isWaitingForAyahsRef.current = false;
      activatedByNavRef.current = {
        ayahs: list,
        index,
        url: ayah.audioUrl,
      };
      const sameUrl =
        lastLoadedUrlRef.current === ayah.audioUrl &&
        Boolean(audio.getAttribute("src"));

      if (!sameUrl) {
        loadSourceOnAudio(ayah.audioUrl);
        setCurrentTime(0);
        setDuration(0);
      } else if (forceRestart) {
        try {
          audio.currentTime = 0;
        } catch {
          // Ignore InvalidStateError if media is not seekable yet
        }
        setCurrentTime(0);
        bumpPositionSync();
      }

      if (shouldPlay) {
        safePlay(audio);
      } else {
        playRequestIdRef.current++;
        pauseAudioInternally(audio);
        bumpPositionSync();
      }

      preloadNextAyah(index);
    },
    [
      bumpPositionSync,
      loadSourceOnAudio,
      pauseAudioInternally,
      preloadNextAyah,
      safePlay,
    ],
  );

  const startBismillahThen = useCallback(
    (onDone: () => void) => {
      const audio = audioRef.current;
      if (!audio) {
        onDone();
        return;
      }
      activatedByNavRef.current = null;
      isBismillahPlayingRef.current = true;
      afterBismillahRef.current = onDone;
      setIsBismillahPlaying(true);
      loadSourceOnAudio(bismillahUrl);
      safePlay(audio);
    },
    [loadSourceOnAudio, safePlay],
  );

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

  // Sync audio element when ayahs load/unload or currentAyahIndex changes outside
  // imperative navigation (e.g. initial load, range edit, saved loop load).
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (ayahs.length === 0) {
      // Keep the existing src attached during surah/reciter switches so iOS Safari
      // and CarPlay do not relinquish the active AVAudioSession / Now Playing lock.
      playRequestIdRef.current++;
      clearPauseTimer();
      activatedByNavRef.current = null;
      isBismillahPlayingRef.current = false;
      afterBismillahRef.current = null;
      isWaitingForAyahsRef.current = true;
      pauseAudioInternally(audio);
      if (loadError && !isLoading) {
        setIsPlaying(false);
      }
      return;
    }

    const ayah = ayahs[currentAyahIndex];
    if (!ayah || !ayah.audioUrl) return;

    const navActivated = activatedByNavRef.current;
    const isActivatedByNav =
      navActivated !== null &&
      navActivated.ayahs === ayahs &&
      navActivated.index === currentAyahIndex &&
      navActivated.url === ayah.audioUrl;
    activatedByNavRef.current = null;

    if (
      isActivatedByNav &&
      lastLoadedUrlRef.current === ayah.audioUrl &&
      Boolean(audio.getAttribute("src")) &&
      !isWaitingForAyahsRef.current &&
      !isBismillahPlayingRef.current
    ) {
      preloadNextAyah(currentAyahIndex);
      return;
    }

    const wasPlaying = usePlaybackStore.getState().isPlaying && !isPausingRef.current;
    playRequestIdRef.current++;
    clearPauseTimer();
    isBismillahPlayingRef.current = false;
    afterBismillahRef.current = null;
    isWaitingForAyahsRef.current = false;

    if (!wasPlaying) {
      pauseAudioInternally(audio);
    }

    if (lastLoadedUrlRef.current !== ayah.audioUrl || !audio.getAttribute("src")) {
      loadSourceOnAudio(ayah.audioUrl);
    } else {
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore InvalidStateError if media is not seekable yet
      }
    }

    if (wasPlaying) {
      safePlay(audio);
    }

    preloadNextAyah(currentAyahIndex);
  }, [
    currentAyahIndex,
    ayahs,
    isLoading,
    loadError,
    clearPauseTimer,
    loadSourceOnAudio,
    pauseAudioInternally,
    preloadNextAyah,
    safePlay,
    setIsPlaying,
  ]);

  const advanceAyah = useCallback(() => {
    const currentAyahs = ayahsRef.current;
    if (currentAyahs.length === 0) return;
    const {
      currentAyahIndex: index,
      isLoopingRange,
      isPlaying: playing,
      playBismillah,
    } = usePlaybackStore.getState();

    if (index >= currentAyahs.length - 1) {
      if (isLoopingRange) {
        repeatCountRef.current = 0;
        if (playBismillah && playing) {
          startBismillahThen(() => {
            if (!usePlaybackStore.getState().isPlaying) return;
            const list = ayahsRef.current;
            const firstAyah = list[0];
            if (!firstAyah || !audioRef.current) return;
            if (usePlaybackStore.getState().currentAyahIndex !== 0) {
              setCurrentAyahIndex(0);
            }
            activateAyah(list, 0, true, true);
          });
        } else {
          setCurrentAyahIndex(0);
          activateAyah(currentAyahs, 0, playing, true);
        }
      } else {
        setIsPlaying(false);
        setCurrentAyahIndex(0);
        activateAyah(currentAyahs, 0, false, true);
      }
    } else {
      repeatCountRef.current = 0;
      const nextIdx = index + 1;
      setCurrentAyahIndex(nextIdx);
      activateAyah(currentAyahs, nextIdx, playing, true);
    }
  }, [activateAyah, setCurrentAyahIndex, setIsPlaying, startBismillahThen]);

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

      const { repeatEachAyah, pauseBetweenAyahsMs, isPlaying: playing } =
        usePlaybackStore.getState();

      if (repeatCountRef.current < repeatEachAyah - 1) {
        repeatCountRef.current += 1;
        try {
          audio.currentTime = 0;
        } catch {
          // Ignore InvalidStateError if media is not seekable yet
        }
        setCurrentTime(0);
        if (playing) {
          safePlay(audio);
        }
        bumpPositionSync();
        return;
      }

      repeatCountRef.current = 0;
      if (pauseBetweenAyahsMs > 0) {
        isPausingRef.current = true;
        pauseTimerRef.current = setTimeout(() => {
          isPausingRef.current = false;
          pauseTimerRef.current = null;
          advanceAyah();
        }, pauseBetweenAyahsMs);
      } else {
        advanceAyah();
      }
    };

    const onLoadStart = () => {
      setCurrentTime(0);
      setDuration(0);
      setIsBismillahPlaying(isBismillahPlayingRef.current);
      bumpPositionSync();
    };
    const onEmptied = () => {
      setCurrentTime(0);
      setDuration(0);
      setIsBuffering(false);
      setIsBismillahPlaying(isBismillahPlayingRef.current);
      bumpPositionSync();
    };
    const onWaiting = () => setIsBuffering(true);
    const onCanPlay = () => setIsBuffering(false);
    const onLoadedMetadata = () => {
      // Safari can reset playbackRate to 1 when loading a new source.
      audio.playbackRate = usePlaybackStore.getState().playbackRate;
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      bumpPositionSync();
    };
    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onDurationChange = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      bumpPositionSync();
    };
    const onSeeked = () => {
      setCurrentTime(audio.currentTime);
      bumpPositionSync();
    };
    const onRateChange = () => {
      bumpPositionSync();
    };

    // Sync external OS / CarPlay / headphone interruptions back to store state.
    const onPlaying = () => {
      if (audio.paused) return;
      expectedPauseCountRef.current = 0;
      setIsBuffering(false);
      if (!usePlaybackStore.getState().isPlaying) {
        setIsPlaying(true);
      }
      bumpPositionSync();
    };
    const onPause = () => {
      if (expectedPauseCountRef.current > 0) {
        expectedPauseCountRef.current -= 1;
        return;
      }
      if (
        !audio.paused ||
        isPausingRef.current ||
        isWaitingForAyahsRef.current ||
        audio.ended
      ) {
        return;
      }
      if (usePlaybackStore.getState().isPlaying) {
        setIsPlaying(false);
      }
      bumpPositionSync();
    };
    const onError = () => {
      if (
        isWaitingForAyahsRef.current ||
        !lastLoadedUrlRef.current ||
        audio.error?.code === MediaError.MEDIA_ERR_ABORTED
      ) {
        return;
      }
      const attrSrc = audio.getAttribute("src");
      if (attrSrc && attrSrc !== lastLoadedUrlRef.current) {
        return;
      }
      setIsBuffering(false);
      if (isBismillahPlayingRef.current) {
        const next = afterBismillahRef.current;
        clearBismillahState();
        if (usePlaybackStore.getState().isPlaying) {
          next?.();
        }
        return;
      }
      setIsPlaying(false);
      bumpPositionSync();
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
    audio.addEventListener("ratechange", onRateChange);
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
      audio.removeEventListener("ratechange", onRateChange);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("error", onError);
    };
  }, [advanceAyah, bumpPositionSync, clearBismillahState, safePlay, setIsPlaying]);

  useEffect(() => {
    const audio = audioRef.current;
    const preloader = preloadAudioRef.current;
    const requestIdRef = playRequestIdRef;
    return () => {
      clearPauseTimer();
      requestIdRef.current++;
      if (audio) {
        pauseAudioInternally(audio);
        audio.removeAttribute("src");
        audio.load();
      }
      if (preloader) {
        preloader.removeAttribute("src");
      }
      lastLoadedUrlRef.current = null;
    };
  }, [clearPauseTimer, pauseAudioInternally]);

  const play = useCallback(() => {
    const audio = audioRef.current;
    const list = ayahsRef.current;
    if (!audio || list.length === 0) return;
    const { currentAyahIndex: index, playBismillah } = usePlaybackStore.getState();
    const ayah = list[index];
    if (!ayah || !ayah.audioUrl) return;

    if (
      !audio.paused &&
      lastLoadedUrlRef.current === ayah.audioUrl &&
      !isWaitingForAyahsRef.current &&
      !isBismillahPlayingRef.current
    ) {
      clearPauseTimer();
      setIsPlaying(true);
      bumpPositionSync();
      return;
    }

    clearPauseTimer();
    setIsPlaying(true);

    // Resume mid-Bismillah without restarting it.
    if (isBismillahPlayingRef.current && lastLoadedUrlRef.current === bismillahUrl) {
      safePlay(audio);
      return;
    }

    if (index === 0 && playBismillah && audio.currentTime === 0) {
      startBismillahThen(() => {
        if (!usePlaybackStore.getState().isPlaying) return;
        const currentList = ayahsRef.current;
        const firstAyah = currentList[0];
        if (!firstAyah || !audioRef.current) return;
        activateAyah(currentList, 0, true, true);
      });
      return;
    }

    activateAyah(list, index, true, false);
  }, [
    activateAyah,
    bumpPositionSync,
    clearPauseTimer,
    safePlay,
    setIsPlaying,
    startBismillahThen,
  ]);

  const pause = useCallback(() => {
    playRequestIdRef.current++;
    clearPauseTimer();
    if (audioRef.current) {
      pauseAudioInternally(audioRef.current);
    }
    setIsBuffering(false);
    setIsPlaying(false);
    bumpPositionSync();
  }, [bumpPositionSync, clearPauseTimer, pauseAudioInternally, setIsPlaying]);

  const stop = useCallback(() => {
    playRequestIdRef.current++;
    clearPauseTimer();
    clearBismillahState();
    activatedByNavRef.current = null;
    repeatCountRef.current = 0;
    setIsBuffering(false);
    setIsPlaying(false);
    setCurrentAyahIndex(0);

    const audio = audioRef.current;
    const firstAyah = ayahsRef.current[0];
    if (audio) {
      pauseAudioInternally(audio);
      if (firstAyah?.audioUrl && lastLoadedUrlRef.current !== firstAyah.audioUrl) {
        loadSourceOnAudio(firstAyah.audioUrl);
        setDuration(0);
      } else {
        try {
          audio.currentTime = 0;
        } catch {
          // Ignore InvalidStateError if media is not seekable yet
        }
      }
    }
    setCurrentTime(0);
    bumpPositionSync();
  }, [
    bumpPositionSync,
    clearBismillahState,
    clearPauseTimer,
    loadSourceOnAudio,
    pauseAudioInternally,
    setCurrentAyahIndex,
    setIsPlaying,
  ]);

  const nextAyah = useCallback(() => {
    const list = ayahsRef.current;
    if (list.length === 0) return;
    clearPauseTimer();
    clearBismillahState();
    repeatCountRef.current = 0;

    const { currentAyahIndex: index, isLoopingRange, isPlaying: playing } =
      usePlaybackStore.getState();

    if (index >= list.length - 1) {
      if (isLoopingRange) {
        setCurrentAyahIndex(0);
        activateAyah(list, 0, playing, true);
      } else {
        setIsPlaying(false);
        setCurrentAyahIndex(0);
        activateAyah(list, 0, false, true);
      }
    } else {
      const nextIdx = index + 1;
      setCurrentAyahIndex(nextIdx);
      activateAyah(list, nextIdx, playing, true);
    }
  }, [activateAyah, clearBismillahState, clearPauseTimer, setCurrentAyahIndex, setIsPlaying]);

  const prevAyah = useCallback(() => {
    const list = ayahsRef.current;
    if (list.length === 0) return;
    clearPauseTimer();
    clearBismillahState();
    repeatCountRef.current = 0;

    const { currentAyahIndex: index, isLoopingRange, isPlaying: playing } =
      usePlaybackStore.getState();

    if (index > 0) {
      const prevIdx = index - 1;
      setCurrentAyahIndex(prevIdx);
      activateAyah(list, prevIdx, playing, true);
    } else if (isLoopingRange && list.length > 1) {
      const lastIdx = list.length - 1;
      setCurrentAyahIndex(lastIdx);
      activateAyah(list, lastIdx, playing, true);
    } else {
      activateAyah(list, index, playing, true);
    }
  }, [activateAyah, clearBismillahState, clearPauseTimer, setCurrentAyahIndex]);

  const nextSurah = useCallback(() => {
    playRequestIdRef.current++;
    clearPauseTimer();
    clearBismillahState();
    activatedByNavRef.current = null;
    repeatCountRef.current = 0;
    storeNextSurah({ preservePlaying: usePlaybackStore.getState().isPlaying });
  }, [clearBismillahState, clearPauseTimer, storeNextSurah]);

  const prevSurah = useCallback(() => {
    playRequestIdRef.current++;
    clearPauseTimer();
    clearBismillahState();
    activatedByNavRef.current = null;
    repeatCountRef.current = 0;
    storePrevSurah({ preservePlaying: usePlaybackStore.getState().isPlaying });
  }, [clearBismillahState, clearPauseTimer, storePrevSurah]);

  const seekTo = useCallback(
    (timeSeconds: number, fastSeek = false) => {
      const audio = audioRef.current;
      if (
        !audio ||
        !Number.isFinite(timeSeconds) ||
        !Number.isFinite(audio.duration) ||
        audio.duration <= 0
      ) {
        return;
      }
      const clamped = Math.min(Math.max(0, timeSeconds), audio.duration);
      try {
        if (fastSeek && typeof audio.fastSeek === "function") {
          audio.fastSeek(clamped);
        } else {
          audio.currentTime = clamped;
        }
      } catch {
        // Ignore InvalidStateError if media is not seekable yet
        return;
      }
      setCurrentTime(clamped);
      bumpPositionSync();
    },
    [bumpPositionSync],
  );

  const setCurrentIndex = useCallback(
    (index: number) => {
      const list = ayahsRef.current;
      if (list.length === 0) return;
      const clamped = Math.min(Math.max(0, index), list.length - 1);
      clearPauseTimer();
      clearBismillahState();
      repeatCountRef.current = 0;
      setCurrentAyahIndex(clamped);
      activateAyah(list, clamped, usePlaybackStore.getState().isPlaying, true);
    },
    [activateAyah, clearBismillahState, clearPauseTimer, setCurrentAyahIndex],
  );

  const getPositionState = useCallback((): MediaPositionState | null => {
    const audio = audioRef.current;
    if (!audio || isWaitingForAyahsRef.current || !lastLoadedUrlRef.current) {
      return null;
    }
    const dur = audio.duration;
    const pos = audio.currentTime;
    const rate = usePlaybackStore.getState().playbackRate;
    if (
      !Number.isFinite(dur) ||
      dur <= 0 ||
      !Number.isFinite(pos) ||
      !Number.isFinite(rate) ||
      rate <= 0
    ) {
      return null;
    }
    return {
      duration: dur,
      playbackRate: rate,
      position: Math.min(Math.max(0, pos), dur),
    };
  }, []);

  const effectiveCurrentTime = ayahs.length === 0 ? 0 : currentTime;
  const effectiveDuration = ayahs.length === 0 ? 0 : duration;
  const effectiveIsBuffering =
    ayahs.length === 0 ? Boolean(isLoading && isPlaying) : isBuffering;
  const effectiveIsBismillahPlaying =
    ayahs.length === 0 ? false : isBismillahPlaying;
  const hasActiveTrack = ayahs.length > 0 || Boolean(isLoading && isPlaying);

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
      getPositionState,
      positionSyncNonce,
      hasActiveTrack,
      isBuffering: effectiveIsBuffering,
      isBismillahPlaying: effectiveIsBismillahPlaying,
      currentTime: effectiveCurrentTime,
      duration: effectiveDuration,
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
      getPositionState,
      positionSyncNonce,
      hasActiveTrack,
      effectiveIsBuffering,
      effectiveIsBismillahPlaying,
      effectiveCurrentTime,
      effectiveDuration,
    ],
  );
}
