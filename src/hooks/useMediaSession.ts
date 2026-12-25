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

    const {
        isBismillahPlaying,
        getPositionState,
        positionSyncNonce,
        hasActiveTrack,
    } = audioPlayerResult;
    const currentAyahNumber = startAyah + currentAyahIndex;

    const mediaSessionManagerRef = useRef<MediaSessionManager | null>(null);
    const lastMetadataKeyRef = useRef<string>("");
    const playerActionsRef = useRef<PlayerActions | null>(null);

    useLayoutEffect(() => {
        playerActionsRef.current = {
            play: audioPlayerResult.play,
            pause: audioPlayerResult.pause,
            stop: audioPlayerResult.stop,
            nextAyah: audioPlayerResult.nextAyah,
            prevAyah: audioPlayerResult.prevAyah,
            seekTo: audioPlayerResult.seekTo,
        };
    });

    // One-time setup: never destroy on dependency churn — that clears metadata and lets
    // another tab or app take over the OS / CarPlay transport controls.
    useEffect(() => {
        if (!MediaSessionManager.isAPIAvailable()) return;

        MediaSessionManager.configureAudioSession();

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
        // Map both track and seek buttons to ayah navigation for consistent behavior.
        manager.onSeekBackward(() => {
            playerActionsRef.current?.prevAyah();
        });
        manager.onSeekForward(() => {
            playerActionsRef.current?.nextAyah();
        });
        manager.onPreviousTrack(() => {
            playerActionsRef.current?.prevAyah();
        });
        manager.onNextTrack(() => {
            playerActionsRef.current?.nextAyah();
        });
        manager.onSeekTo((details) => {
            if (typeof details.seekTime === "number") {
                playerActionsRef.current?.seekTo(details.seekTime, details.fastSeek);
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
        m.setState(usePlaybackStore.getState().isPlaying ? "playing" : "paused");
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

    // Sync position state only on discrete media events (metadata, seek, play/pause, ratechange)
    // and track transitions; never clear it transiently while switching tracks so CarPlay's scrubber does not flicker.
    useEffect(() => {
        const m = mediaSessionManagerRef.current;
        if (!m) return;
        const pos = getPositionState();
        if (pos) {
            m.setPositionState(pos);
        } else if (!hasActiveTrack) {
            m.setPositionState();
        }
    }, [
        positionSyncNonce,
        playbackRate,
        isPlaying,
        hasActiveTrack,
        currentAyahNumber,
        isBismillahPlaying,
        getPositionState,
    ]);
};
