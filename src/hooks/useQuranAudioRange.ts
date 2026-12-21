import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { quranClient } from "../api/quranClient";
import type { AyahAudio } from "../types/quran";

interface UseQuranAudioRangeParams {
  surahNumber: number;
  startAyah: number;
  endAyah: number;
  reciterId: string;
}

interface UseQuranAudioRangeResult {
  ayahs: AyahAudio[];
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}

const EMPTY_AYAHS: AyahAudio[] = [];
const surahCache = new Map<string, AyahAudio[]>();

export function useQuranAudioRange({
  surahNumber,
  startAyah,
  endAyah,
  reciterId,
}: UseQuranAudioRangeParams): UseQuranAudioRangeResult {
  const requestKey = `${surahNumber}:${reciterId}`;
  const [loadedSurah, setLoadedSurah] = useState<{ key: string; ayahs: AyahAudio[] }>({
    key: "",
    ayahs: EMPTY_AYAHS,
  });
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<{ key: string; message: string } | null>(null);
  const [refetchTrigger, setRefetchTrigger] = useState(0);

  const requestKeyRef = useRef(requestKey);
  useLayoutEffect(() => {
    requestKeyRef.current = requestKey;
  });

  useEffect(() => {
    const controller = new AbortController();

    // All setState calls happen inside the async IIFE (after the first await),
    // so they are never synchronous in the effect body.
    (async () => {
      await Promise.resolve();
      if (controller.signal.aborted) return;

      const cached = surahCache.get(requestKey);
      if (cached) {
        setLoadedSurah({ key: requestKey, ayahs: cached });
        setErrorState((prev) => (prev?.key === requestKey ? null : prev));
        setLoadingKey((prev) => (prev === requestKey ? null : prev));
        return;
      }

      setLoadingKey(requestKey);
      setErrorState((prev) => (prev?.key === requestKey ? null : prev));

      try {
        const data = await quranClient.getAyahAudioForSurah({
          surahNumber,
          reciterId,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        surahCache.set(requestKey, data);
        setLoadedSurah({ key: requestKey, ayahs: data });
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        setErrorState({
          key: requestKey,
          message: err instanceof Error ? err.message : "Failed to load audio",
        });
      } finally {
        if (!controller.signal.aborted) {
          setLoadingKey((prev) => (prev === requestKey ? null : prev));
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [requestKey, surahNumber, reciterId, refetchTrigger]);

  const refetch = useCallback(() => {
    const key = requestKeyRef.current;
    surahCache.delete(key);
    setErrorState((prev) => (prev?.key === key ? null : prev));
    setRefetchTrigger((t) => t + 1);
  }, []);

  const cachedAyahs = surahCache.get(requestKey);
  const activeAllAyahs =
    loadedSurah.key === requestKey ? loadedSurah.ayahs : (cachedAyahs ?? EMPTY_AYAHS);
  const error = errorState?.key === requestKey ? errorState.message : null;
  const isLoading =
    loadingKey === requestKey || (!surahCache.has(requestKey) && error === null);

  const ayahs = useMemo(
    () =>
      activeAllAyahs.length === 0
        ? EMPTY_AYAHS
        : activeAllAyahs.filter((a) => a.ayahNumber >= startAyah && a.ayahNumber <= endAyah),
    [activeAllAyahs, startAyah, endAyah],
  );

  return { ayahs, isLoading, error, refetch };
}
