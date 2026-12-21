import { usePlaybackStore } from "./store/playbackStore";
import { useQuranAudioRange } from "./hooks/useQuranAudioRange";
import { useAudioPlayer } from "./hooks/useAudioPlayer";
import { useSavedLoops } from "./hooks/useSavedLoops";
import { AppLayout } from "./components/AppLayout";
import { SurahSelector } from "./components/SurahSelector";
import { AyahRangeSelector } from "./components/AyahRangeSelector";
import { ReciterSelector } from "./components/ReciterSelector";
import { AudioControls } from "./components/AudioControls";
import { MemorizationControls } from "./components/MemorizationControls";
import { QuranTextDisplay } from "./components/QuranTextDisplay";
import { CurrentLoopCard } from "./components/CurrentLoopCard";
import { SavedLoopsPanel } from "./components/SavedLoopsPanel";
import { useKeepAwake } from "./hooks/useKeepAwake";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useMediaSession } from "./hooks/useMediaSession";

export default function App() {
  const { selectedSurah, selectedReciter, startAyah, endAyah } =
    usePlaybackStore();

  const { ayahs, isLoading, error, refetch } = useQuranAudioRange({
    surahNumber: selectedSurah.number,
    startAyah,
    endAyah,
    reciterId: selectedReciter.id,
  });

  const player = useAudioPlayer(ayahs, { isLoading, loadError: error });
  useMediaSession(player);
  const { loops, saveLoop, deleteLoop, loadLoop } = useSavedLoops();
  useKeepAwake();
  useKeyboardShortcuts(player, ayahs.length);

  return (
    <AppLayout
      selectionPanel={
        <>
          <SurahSelector />
          <AyahRangeSelector />
          <ReciterSelector />
          {error && (
            <button
              onClick={refetch}
              className="w-full py-2 rounded-lg bg-red-50 text-red-700 text-sm hover:bg-red-100 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-900/60 transition-colors"
            >
              Retry loading audio
            </button>
          )}
        </>
      }
      controlsPanel={
        <>
          <CurrentLoopCard onSave={saveLoop} />
          <hr className="border-stone-100 dark:border-stone-800" />
          <AudioControls player={player} totalAyahs={ayahs.length} />
          <hr className="border-stone-100 dark:border-stone-800" />
          <MemorizationControls />
        </>
      }
      loopsPanel={
        <SavedLoopsPanel
          loops={loops}
          onLoad={loadLoop}
          onDelete={deleteLoop}
        />
      }
      textDisplay={
        <QuranTextDisplay ayahs={ayahs} isLoading={isLoading} error={error} />
      }
    />
  );
}
