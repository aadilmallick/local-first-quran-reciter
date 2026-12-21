import { useRef, useEffect } from "react";
import type { AyahAudio } from "../types/quran";
import { usePlaybackStore } from "../store/playbackStore";
import { useUiSettings } from "../contexts/UiSettingsContext";

const ARABIC_SIZE: Record<string, string> = {
  small: "text-2xl",
  medium: "text-3xl",
  large: "text-4xl",
};

interface Props {
  ayahs: AyahAudio[];
  isLoading: boolean;
  error: string | null;
}

export function QuranTextDisplay({ ayahs, isLoading, error }: Props) {
  const { currentAyahIndex, showArabic, showTranslation } = usePlaybackStore();
  const { arabicFontSize } = useUiSettings();
  const activeRef = useRef<HTMLDivElement | null>(null);

  // Scroll the highlighted ayah into view
  useEffect(() => {
    activeRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [currentAyahIndex]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12 text-stone-500 dark:text-stone-400 text-sm">
        Loading ayahs…
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-red-700 dark:bg-red-950/50 dark:border-red-900 dark:text-red-300 text-sm">
        <strong>Could not load audio:</strong> {error}
      </div>
    );
  }

  if (ayahs.length === 0) {
    return (
      <div className="text-center py-8 text-stone-500 dark:text-stone-400 text-sm">
        Select a surah and ayah range to begin.
      </div>
    );
  }

  if (!showArabic && !showTranslation) {
    return (
      <div className="text-center py-8 text-stone-500 dark:text-stone-400 text-sm">
        Arabic text and translation are hidden.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {ayahs.map((ayah, i) => {
        const isActive = i === currentAyahIndex;
        return (
          <div
            key={ayah.verseKey}
            ref={isActive ? activeRef : null}
            className={`rounded-xl p-4 border transition-all ${
              isActive
                ? "bg-emerald-50 border-emerald-300 shadow-sm dark:bg-emerald-950/50 dark:border-emerald-700"
                : "bg-white border-stone-200/70 hover:border-stone-300 dark:bg-stone-900 dark:border-stone-800 dark:hover:border-stone-700"
            }`}
          >
            {/* Verse number badge */}
            <div className="flex items-center justify-between mb-3">
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-full tabular-nums ${
                  isActive
                    ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-stone-950"
                    : "bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300"
                }`}
              >
                {ayah.verseKey}
              </span>
            </div>

            {/* Arabic text */}
            {showArabic && (
              <p
                dir="rtl"
                className={`${ARABIC_SIZE[arabicFontSize]} leading-loose font-serif text-right mb-3 ${
                  isActive
                    ? "text-emerald-950 dark:text-emerald-100"
                    : "text-stone-800 dark:text-stone-100"
                }`}
              >
                {ayah.textArabic ?? (
                  <span className="text-stone-400 dark:text-stone-500 text-base">
                    Arabic text unavailable
                  </span>
                )}
              </p>
            )}

            {/* Translation */}
            {showTranslation && (
              <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                {ayah.translation ?? (
                  <span className="text-stone-400 dark:text-stone-500 italic">
                    Translation unavailable
                  </span>
                )}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
