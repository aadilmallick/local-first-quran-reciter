export class MediaSessionManager {
    constructor(metadata: MediaMetadata) {
        if (!MediaSessionManager.isAPIAvailable()) {
            throw new Error("MediaSession API is not available");
        }
        navigator.mediaSession.metadata = metadata;
    }

    private setHandler(
        action: MediaSessionAction,
        handler: MediaSessionActionHandler | null,
    ) {
        try {
            navigator.mediaSession.setActionHandler(action, handler);
        } catch {
            // Unsupported action on this browser/platform (e.g. older iOS Safari)
        }
    }

    setMetadata(metadata: MediaMetadata) {
        navigator.mediaSession.metadata = metadata;
    }

    setState(state: MediaSessionPlaybackState) {
        navigator.mediaSession.playbackState = state;
    }

    setPositionState(state?: MediaPositionState) {
        if (typeof navigator.mediaSession.setPositionState !== "function") {
            return;
        }
        try {
            if (!state) {
                navigator.mediaSession.setPositionState();
                return;
            }
            const { duration, playbackRate = 1, position = 0 } = state;
            if (
                duration === undefined ||
                !Number.isFinite(duration) ||
                duration <= 0 ||
                !Number.isFinite(position) ||
                !Number.isFinite(playbackRate) ||
                playbackRate <= 0
            ) {
                return;
            }
            const clampedPosition = Math.min(Math.max(0, position), duration);
            navigator.mediaSession.setPositionState({
                duration,
                playbackRate,
                position: clampedPosition,
            });
        } catch {
            // Ignore InvalidStateError / TypeError on browsers with strict validation
        }
    }

    clearHandler(action: MediaSessionAction) {
        this.setHandler(action, null);
    }

    static isAPIAvailable() {
        return typeof navigator !== "undefined" && "mediaSession" in navigator;
    }

    static configureAudioSession() {
        if (typeof navigator === "undefined" || !("audioSession" in navigator)) {
            return;
        }
        try {
            const audioSession = (
                navigator as Navigator & { audioSession?: { type: string } }
            ).audioSession;
            if (audioSession) {
                audioSession.type = "playback";
            }
        } catch {
            // Ignore unsupported or read-only audioSession implementations
        }
    }

    onPlay(cb: MediaSessionActionHandler) {
        this.setHandler("play", cb);
    }

    onPause(cb: MediaSessionActionHandler) {
        this.setHandler("pause", cb);
    }

    onStop(cb: MediaSessionActionHandler) {
        this.setHandler("stop", cb);
    }

    onSeekBackward(cb: MediaSessionActionHandler) {
        this.setHandler("seekbackward", cb);
    }

    onSeekForward(cb: MediaSessionActionHandler) {
        this.setHandler("seekforward", cb);
    }

    onSeekTo(cb: MediaSessionActionHandler) {
        this.setHandler("seekto", cb);
    }

    onPreviousTrack(cb: MediaSessionActionHandler) {
        this.setHandler("previoustrack", cb);
    }

    onNextTrack(cb: MediaSessionActionHandler) {
        this.setHandler("nexttrack", cb);
    }

    destroy() {
        navigator.mediaSession.metadata = null;
        try {
            navigator.mediaSession.playbackState = "none";
        } catch {
            // Ignore browsers that reject "none"
        }
        this.setPositionState();
        this.setHandler("play", null);
        this.setHandler("pause", null);
        this.setHandler("stop", null);
        this.setHandler("seekbackward", null);
        this.setHandler("seekforward", null);
        this.setHandler("seekto", null);
        this.setHandler("previoustrack", null);
        this.setHandler("nexttrack", null);
    }
}
