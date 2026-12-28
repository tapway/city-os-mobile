/**
 * Playing a ticket camera's live video (HLS).
 *
 * hls.js plays it, and is only downloaded when someone presses Watch Live. It needs
 * MediaSource, or ManagedMediaSource on iPhones (iOS 17.1 and later). Older iPhones
 * fall back to the browser's own HLS player, which can stall on these streams.
 */

/** Live video needs the camera system's own reference; older tickets hold a short code instead. */
export function canWatchLive(cameraId: string | null | undefined): boolean {
  return /^[0-9a-f]{32}$/.test(cameraId ?? '');
}

export interface Playback {
  stop: () => void;
}

/** hls.js where it works, else the browser's own player. Rejects when neither can play. */
export async function attachLive(video: HTMLVideoElement, url: string, onError: () => void): Promise<Playback> {
  if ('MediaSource' in window || 'ManagedMediaSource' in window) {
    const { default: Hls } = await import('hls.js/light');
    if (Hls.isSupported()) {
      const hls = new Hls({
        liveSyncDurationCount: 2,
        manifestLoadPolicy: {
          default: {
            // The first playlist waits up to 20 s for the camera's first picture.
            maxTimeToFirstByteMs: 25_000,
            maxLoadTimeMs: 25_000,
            timeoutRetry: null,
            errorRetry: null,
          },
        },
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) onError();
      });
      hls.loadSource(url);
      hls.attachMedia(video);
      return { stop: () => hls.destroy() };
    }
  }
  if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.addEventListener('error', onError);
    video.src = url;
    return {
      stop: () => {
        video.removeEventListener('error', onError);
        video.removeAttribute('src');
        video.load(); // stops the download
      },
    };
  }
  throw new Error('This browser cannot play live video');
}
