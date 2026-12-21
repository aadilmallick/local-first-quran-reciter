import { useEffect, useLayoutEffect, useRef } from "react";
import { MediaSessionManager } from "@/lib/MediaSessionManager";
import { usePlaybackStore } from "@/store/playbackStore";
import { formatRangeLabel } from "@/utils/quran";
import type { UseAudioPlayerResult } from "./useAudioPlayer";

const ARTWORK_SIZES = [96, 128, 192, 256, 384, 512] as const;

function buildArtwork(): MediaImage[] {
    const origin =
        typeof window !== "undefined" ? window.location.origin : "";
    return ARTWORK_SIZES.map((size) => ({
        src: `${origin}/icons/quran-${size}x${size}.png`,
        type: "image/png",
        sizes: `${size}x${size}`,
    }));
}

function getMediaMetadata(
    surahNameEnglish: string,
    rangeLabel: string,
    reciterName: string,
    currentAyahNumber: number,
    isBismillahPlaying: boolean,
) {
    return new MediaMetadata({
        title: isBismillahPlaying
            ? `${surahNameEnglish} · Bismillah`
            : `${surahNameEnglish} · Ayah ${currentAyahNumber}`,
        artist: reciterName,
        album: rangeLabel,
        artwork: buildArtwork(),
    });
}

type PlayerActions = Pick<
    UseAudioPlayerResult,
    | "play"
    | "pause"
    | "stop"
    | "nextAyah"
    | "prevAyah"
    | "nextSurah"
    | "prevSurah"
    | "seekTo"
>;

export const useMediaSession = (audioPlayerResult: UseAudioPlayerResult) => {
    const selectedSurah = usePlaybackStore((s) => s.selectedSurah);
    const selectedReciter = usePlaybackStore((s) => s.selectedReciter);
    const startAyah = usePlaybackStore((s) => s.startAyah);
    const endAyah = usePlaybackStore((s) => s.endAyah);
    const currentAyahIndex = usePlaybackStore((s) => s.currentAyahIndex);
    const isPlaying = usePlaybackStore((s) => s.isPlaying);
    const playbackRate = usePlaybackStore((s) => s.playbackRate);

    const { isBismillahPlaying, currentTime, duration } = audioPlayerResult;
    const currentAyahNumber = startAyah + currentAyahIndex;

    const mediaSessionManagerRef = useRef<MediaSessionManager | null>(null);
    const lastMetadataKeyRef = useRef<string>("");
    const lastPositionSyncRef = useRef<{ time: number; duration: number; rate: number }>({
        time: -1,
        duration: -1,
        rate: -1,
    });
    const playerActionsRef = useRef<PlayerActions | null>(null);

    useLayoutEffect(() => {
        playerActionsRef.current = {
            play: audioPlayerResult.play,
            pause: audioPlayerResult.pause,
            stop: audioPlayerResult.stop,
            nextAyah: audioPlayerResult.nextAyah,
            prevAyah: audioPlayerResult.prevAyah,
            nextSurah: audioPlayerResult.nextSurah,
            prevSurah: audioPlayerResult.prevSurah,
            seekTo: audioPlayerResult.seekTo,
        };
    });

    // One-time setup: never destroy on dependency churn — that clears metadata and lets
    // another tab or app take over the OS / CarPlay transport controls.
    useEffect(() => {
        if (!MediaSessionManager.isAPIAvailable()) return;

        const state = usePlaybackStore.getState();
        const initialAyah = state.startAyah + state.currentAyahIndex;
        const rangeLabel = formatRangeLabel(
            state.selectedSurah,
            state.startAyah,
            state.endAyah,
        );
        const manager = new MediaSessionManager(
            getMediaMetadata(
                state.selectedSurah.nameEnglish,
                rangeLabel,
                state.selectedReciter.name,
                initialAyah,
                false,
            ),
        );
        lastMetadataKeyRef.current = `${state.selectedSurah.number}:${state.selectedReciter.id}:${state.startAyah}:${state.endAyah}:${initialAyah}:0`;
        mediaSessionManagerRef.current = manager;
        manager.setState(state.isPlaying ? "playing" : "paused");

        manager.onPlay(() => {
            playerActionsRef.current?.play();
        });
        manager.onPause(() => {
            playerActionsRef.current?.pause();
        });
        manager.onStop(() => {
            playerActionsRef.current?.stop();
        });
        // Track buttons (next/back) move forward/backward one ayah
        manager.onPreviousTrack(() => {
            playerActionsRef.current?.prevAyah();
        });
        manager.onNextTrack(() => {
            playerActionsRef.current?.nextAyah();
        });
        // Skip buttons (seek backward/forward) move to previous/next surah
        manager.onSeekBackward(() => {
            playerActionsRef.current?.prevSurah();
        });
        manager.onSeekForward(() => {
            playerActionsRef.current?.nextSurah();
        });
        manager.onSeekTo((details) => {
            if (typeof details.seekTime === "number") {
                playerActionsRef.current?.seekTo(details.seekTime);
            }
        });

        return () => {
            manager.destroy();
            mediaSessionManagerRef.current = null;
            lastMetadataKeyRef.current = "";
        };
    }, []);

    // Update metadata only when it actually changes (zero redundant MediaMetadata allocations).
    useEffect(() => {
        const m = mediaSessionManagerRef.current;
        if (!m) return;
        const key = `${selectedSurah.number}:${selectedReciter.id}:${startAyah}:${endAyah}:${currentAyahNumber}:${isBismillahPlaying ? 1 : 0}`;
        if (lastMetadataKeyRef.current === key) return;
        lastMetadataKeyRef.current = key;

        m.setMetadata(
            getMediaMetadata(
                selectedSurah.nameEnglish,
                formatRangeLabel(selectedSurah, startAyah, endAyah),
                selectedReciter.name,
                currentAyahNumber,
                isBismillahPlaying,
            ),
        );
    }, [
        selectedSurah,
        selectedReciter,
        startAyah,
        endAyah,
        currentAyahNumber,
        isBismillahPlaying,
    ]);

    useEffect(() => {
        const m = mediaSessionManagerRef.current;
        if (!m) return;
        m.setState(isPlaying ? "playing" : "paused");
    }, [isPlaying]);

    // Sync position state so CarPlay / Lock Screen progress bar stays accurate without spamming updates.
    useEffect(() => {
        const m = mediaSessionManagerRef.current;
        if (!m) return;
        if (!Number.isFinite(duration) || duration <= 0) {
            m.setPositionState();
            lastPositionSyncRef.current = { time: -1, duration: -1, rate: -1 };
            return;
        }
        const prev = lastPositionSyncRef.current;
        const timeDelta = Math.abs(currentTime - prev.time);
        const shouldSync =
            prev.duration !== duration ||
            prev.rate !== playbackRate ||
            !isPlaying ||
            timeDelta >= 1 ||
            currentTime < prev.time;
        if (!shouldSync) return;

        lastPositionSyncRef.current = {
            time: currentTime,
            duration,
            rate: playbackRate,
        };
        m.setPositionState({
            duration,
            playbackRate,
            position: currentTime,
        });
    }, [currentTime, duration, playbackRate, isPlaying]);
};
