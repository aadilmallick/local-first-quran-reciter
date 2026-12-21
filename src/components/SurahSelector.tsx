import { useState } from "react";
import { SURAHS } from "../api/surahs";
import { usePlaybackStore } from "../store/playbackStore";

export function SurahSelector() {
  const { selectedSurah, setSelectedSurah } = usePlaybackStore();
  const [search, setSearch] = useState("");

  const filtered = SURAHS.filter((s) => {
    const q = search.toLowerCase();
    return (
      s.nameEnglish.toLowerCase().includes(q) ||
      s.nameArabic.includes(q) ||
      String(s.number).includes(q)
    );
  });

  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-semibold text-stone-600 dark:text-stone-300 uppercase tracking-wide">
        Surah
      </label>
      <input
        type="text"
        placeholder="Search surah..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-emerald-400 dark:focus:ring-emerald-500 bg-stone-50 dark:bg-stone-800/70"
      />
      <select
        value={selectedSurah.number}
        onChange={(e) => {
          const surah = SURAHS.find((s) => s.number === Number(e.target.value));
          if (surah) setSelectedSurah(surah);
        }}
        className="px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-400 dark:focus:ring-emerald-500 bg-white dark:bg-stone-800/70"
        size={6}
      >
        {filtered.map((s) => (
          <option
            key={s.number}
            value={s.number}
            className="bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 py-0.5"
          >
            {s.number}. {s.nameEnglish} · {s.nameArabic} ({s.ayahCount})
          </option>
        ))}
      </select>
      <p className="text-xs text-stone-500 dark:text-stone-400">
        {selectedSurah.nameEnglish} — {selectedSurah.englishMeaning} — {selectedSurah.ayahCount} ayahs
      </p>
    </div>
  );
}
