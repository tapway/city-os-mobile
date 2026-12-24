import { useEffect, useRef, useState } from 'react';
import { startLive } from '../lib/help-api';
import { attachH5 } from '../lib/h5player';
import { attachLive, type Playback } from '../lib/live-video';
import { useLang } from '../i18n/react';

/** No picture from H5player by then: switch to HLS. Real cameras took up to 3 seconds. */
export const H5_WAIT_MS = 10_000;

interface Props {
  ticketUid: string;
  /** `failed`: it never played. `ended`: it played and then stopped. */
  onEnd: (reason: 'failed' | 'ended') => void;
}

/**
 * Live video from the ticket's camera: H5player first, HLS when that cannot play or stops.
 * Stops when the app goes to the background, to save data.
 */
export function LiveVideo({ ticketUid, onEnd }: Props) {
  const { t } = useLang();
  const box = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [player, setPlayer] = useState<'h5' | 'hls'>('h5');

  useEffect(() => {
    let done = false;
    let played = false;
    let playback: Playback | null = null;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const video = ref.current!;

    const end = (reason: 'failed' | 'ended') => {
      if (done) return;
      done = true;
      onEnd(reason);
    };
    const onPlaying = () => {
      clearTimeout(wait);
      played = true;
      setPlaying(true);
    };
    const onHidden = () => {
      if (document.hidden) end('ended');
    };
    video.addEventListener('playing', onPlaying);
    document.addEventListener('visibilitychange', onHidden);

    const playHls = async (url: string | null) => {
      clearTimeout(wait);
      playback?.stop();
      playback = null;
      if (done) return;
      setPlaying(false);
      setPlayer('hls');
      try {
        if (!url) throw new Error('No HLS');
        const started = await attachLive(video, url, () => end(played ? 'ended' : 'failed'));
        if (done) started.stop();
        else playback = started;
      } catch {
        end(played ? 'ended' : 'failed');
      }
    };

    void (async () => {
      try {
        const link = await startLive(ticketUid);
        if (done) return;
        expiry = setTimeout(() => end('ended'), link.expires_in * 1000);
        if (!link.ws_url) return void playHls(link.url);
        const fallBack = () => void playHls(link.url);
        wait = setTimeout(fallBack, H5_WAIT_MS);
        playback = attachH5(box.current!, link.ws_url, onPlaying, fallBack);
      } catch {
        end('failed');
      }
    })();

    return () => {
      done = true;
      clearTimeout(expiry);
      clearTimeout(wait);
      video.removeEventListener('playing', onPlaying);
      document.removeEventListener('visibilitychange', onHidden);
      playback?.stop();
    };
  }, [ticketUid, onEnd]);

  return (
    <div className="relative aspect-video w-full bg-black" data-player={player}>
      {/* H5player fills this box itself, so React must never put anything in it. */}
      <div
        ref={box}
        role="img"
        aria-label={t('camera.liveAlt')}
        className={player === 'h5' ? 'absolute inset-0' : 'hidden'}
        data-testid="live-h5"
      />
      {/* Muted and inline, or phones refuse to start it by itself. The camera has no sound. */}
      <video
        ref={ref}
        autoPlay
        muted
        playsInline
        controls
        aria-label={t('camera.liveAlt')}
        className={player === 'hls' ? 'block h-full w-full object-contain' : 'hidden'}
        data-testid="live-video"
      />
      {playing ? (
        <span className="absolute right-2 top-2 rounded bg-red-700 px-2 py-0.5 text-xs font-medium text-white">
          {t('camera.live')}
        </span>
      ) : (
        <span role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-white">
          {t('camera.liveLoading')}
        </span>
      )}
    </div>
  );
}
