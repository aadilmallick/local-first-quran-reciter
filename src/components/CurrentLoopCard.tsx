import { Bookmark } from "lucide-react";
import { useState } from "react";
import { usePlaybackStore } from "../store/playbackStore";
import { formatRangeLabel } from "../utils/quran";

interface Props {
  onSave: (name: string) => void;
}

export function CurrentLoopCard({ onSave }: Props) {
  const { selectedSurah, selectedReciter, startAyah, endAyah } =
    usePlaybackStore();
  const [saving, setSaving] = useState(false);
  const [loopName, setLoopName] = useState("");

  const defaultName = formatRangeLabel(selectedSurah, startAyah, endAyah);

  const handleSave = () => {
    const name = loopName.trim() || defaultName;
    onSave(name);
    setLoopName("");
    setSaving(false);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-stone-800 dark:text-stone-100 text-base">
            {selectedSurah.nameEnglish}
            <span className="ml-2 text-stone-500 dark:text-stone-400 text-sm font-normal">
              {selectedSurah.nameArabic}
            </span>
          </h3>
          <p className="text-sm text-emerald-700 dark:text-emerald-400 font-medium">
            {defaultName}
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {selectedReciter.name}
          </p>
        </div>
        <button
          onClick={() => setSaving(!saving)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-400 dark:hover:bg-emerald-900/60 text-sm font-medium transition-colors shrink-0"
        >
          <Bookmark size={15} />
          Save
        </button>
      </div>

      {saving && (
        <div className="flex gap-2">
          <input
            autoFocus
            type="text"
            placeholder={defaultName}
            value={loopName}
            onChange={(e) => {
              setLoopName(e.target.value);
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") handleSave();
              if (e.key === "Escape") setSaving(false);
            }}
            className="flex-1 px-3 py-1.5 rounded-lg border border-emerald-400 dark:border-emerald-700 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-emerald-400 dark:focus:ring-emerald-500 bg-white dark:bg-stone-800/70"
          />
          <button
            onClick={handleSave}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-sm hover:bg-emerald-700 dark:bg-emerald-500 dark:text-stone-950 dark:hover:bg-emerald-400 transition-colors"
          >
            Save
          </button>
          <button
            onClick={() => {
              setSaving(false);
              setLoopName("");
            }}
            className="px-3 py-1.5 rounded-lg bg-stone-100 text-stone-600 text-sm hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700 transition-colors"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
