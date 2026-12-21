import {
  ChevronsLeft,
  ChevronsRight,
  Loader2,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Square,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useRef } from "react";
import { usePlaybackStore } from "../store/playbackStore";
import type { UseAudioPlayerResult } from "../hooks/useAudioPlayer";

interface Props {
  player: UseAudioPlayerResult;
  totalAyahs: number;
}

const SPEEDS = [0.75, 1, 1.25, 1.5];

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function AudioControls({ player, totalAyahs }: Props) {
  const {
    currentAyahIndex,
    isPlaying,
    isLoopingRange,
    playbackRate,
    volume,
    startAyah,
    toggleLoop,
    setPlaybackRate,
    setVolume,
  } = usePlaybackStore();

  const prevVolumeRef = useRef(volume > 0 ? volume : 1);

  const {
    play,
    pause,
    stop,
    nextAyah,
    prevAyah,
    nextSurah,
    prevSurah,
    seekTo,
    isBuffering,
    isBismillahPlaying,
    currentTime,
    duration,
  } = player;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const currentAyahNumber = startAyah + currentAyahIndex;

  return (
    <div className="flex flex-col gap-4">
      {/* Current ayah display */}
      <div className="flex items-center justify-between text-sm text-stone-600 dark:text-stone-400">
        <span>
          {isBismillahPlaying ? (
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              Bismillah
            </span>
          ) : (
            <>
              Ayah{" "}
              <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {currentAyahNumber}
              </span>
              {totalAyahs > 0 && (
                <span className="tabular-nums"> of {startAyah + totalAyahs - 1}</span>
              )}
            </>
          )}
        </span>
        {isBuffering ? (
          <span className="flex items-center gap-1 text-stone-500 dark:text-stone-400">
            <Loader2 size={14} className="animate-spin" /> Buffering...
          </span>
        ) : (
          <span className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        )}
      </div>

      {/* Seekable progress bar */}
      <div className="relative flex items-center">
        <input
          type="range"
          min={0}
          max={duration > 0 ? duration : 0}
          step={0.1}
          value={Math.min(currentTime, duration > 0 ? duration : 0)}
          disabled={duration <= 0}
          onChange={(e) => seekTo(parseFloat(e.target.value))}
          aria-label="Seek audio position"
          className="w-full h-1.5 accent-emerald-600 dark:accent-emerald-500 cursor-pointer disabled:cursor-default disabled:opacity-50"
          style={{
            backgroundSize: `${progressPct}% 100%`,
          }}
        />
      </div>

      {/* Main controls */}
      <div className="flex items-center justify-center gap-1.5 sm:gap-2">
        <button
          onClick={(e) => { prevSurah(); e.currentTarget.blur(); }}
          className="p-2 rounded-full text-stone-500 hover:bg-stone-100 hover:text-stone-800 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100 transition-colors"
          title="Previous surah"
          aria-label="Previous surah"
        >
          <ChevronsLeft size={20} />
        </button>

        <button
          onClick={(e) => { prevAyah(); e.currentTarget.blur(); }}
          disabled={totalAyahs === 0}
          className="p-2 rounded-full text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800 disabled:opacity-30 transition-colors"
          title="Previous ayah (←)"
          aria-label="Previous ayah"
        >
          <SkipBack size={20} />
        </button>

        <button
          onClick={(e) => {
            if (isPlaying) {
              pause();
            } else {
              play();
            }
            e.currentTarget.blur();
          }}
          disabled={totalAyahs === 0}
          className="p-3 rounded-full bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-stone-950 disabled:opacity-30 shadow-md transition-colors"
          title={isPlaying ? "Pause (Space)" : "Play (Space)"}
          aria-label={isPlaying ? "Pause" : "Play"}
        >
          {isPlaying ? <Pause size={22} /> : <Play size={22} />}
        </button>

        <button
          onClick={(e) => { stop(); e.currentTarget.blur(); }}
          disabled={totalAyahs === 0}
          className="p-2 rounded-full text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800 disabled:opacity-30 transition-colors"
          title="Stop"
          aria-label="Stop"
        >
          <Square size={18} />
        </button>

        <button
          onClick={(e) => { nextAyah(); e.currentTarget.blur(); }}
          disabled={totalAyahs === 0}
          className="p-2 rounded-full text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800 disabled:opacity-30 transition-colors"
          title="Next ayah (→)"
          aria-label="Next ayah"
        >
          <SkipForward size={20} />
        </button>

        <button
          onClick={(e) => { nextSurah(); e.currentTarget.blur(); }}
          className="p-2 rounded-full text-stone-500 hover:bg-stone-100 hover:text-stone-800 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100 transition-colors"
          title="Next surah"
          aria-label="Next surah"
        >
          <ChevronsRight size={20} />
        </button>

        <button
          onClick={(e) => { toggleLoop(); e.currentTarget.blur(); }}
          className={`p-2 rounded-full transition-colors ${
            isLoopingRange
              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-400"
              : "text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"
          }`}
          title="Toggle loop"
          aria-label="Toggle loop"
          aria-pressed={isLoopingRange}
        >
          <Repeat size={18} />
        </button>
      </div>

      {/* Playback speed */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-stone-500 dark:text-stone-400 w-12">Speed</span>
        <div className="flex gap-1">
          {SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => setPlaybackRate(s)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                playbackRate === s
                  ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-stone-950"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700"
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      {/* Volume */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => {
            if (volume > 0) {
              prevVolumeRef.current = volume;
              setVolume(0);
            } else {
              setVolume(prevVolumeRef.current);
            }
          }}
          className="text-stone-600 hover:text-emerald-700 dark:text-stone-400 dark:hover:text-emerald-400 transition-colors shrink-0"
          title={volume === 0 ? "Unmute" : "Mute"}
          aria-label={volume === 0 ? "Unmute" : "Mute"}
        >
          {volume === 0 ? (
            <VolumeX size={18} />
          ) : volume < 0.5 ? (
            <Volume1 size={18} />
          ) : (
            <Volume2 size={18} />
          )}
        </button>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={volume}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            if (v > 0) prevVolumeRef.current = v;
            setVolume(v);
          }}
          aria-label="Volume"
          className="w-full accent-emerald-600 dark:accent-emerald-500 h-1.5 cursor-pointer"
          title={`Volume ${Math.round(volume * 100)}%`}
        />
        <span className="text-xs text-stone-500 dark:text-stone-400 w-8 text-right tabular-nums">
          {Math.round(volume * 100)}%
        </span>
      </div>
    </div>
  );
}
