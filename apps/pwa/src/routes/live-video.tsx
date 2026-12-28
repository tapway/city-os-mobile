import { useEffect, useRef, useState } from 'react';
import { startLive } from '../lib/help-api';
import { attachLive, type Playback } from '../lib/live-video';
import { useLang } from '../i18n/react';

interface Props {
  ticketUid: string;
  /** `failed`: it never played. `ended`: it played and then stopped. */
  onEnd: (reason: 'failed' | 'ended') => void;
}

/** Live video from the ticket's camera. Stops when the app goes to the background, to save data. */
export function LiveVideo({ ticketUid, onEnd }: Props) {
  const { t } = useLang();
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let done = false;
    let played = false;
    let playback: Playback | null = null;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    const video = ref.current!;

    const end = (reason: 'failed' | 'ended') => {
      if (done) return;
      done = true;
      onEnd(reason);
    };
    const onPlaying = () => {
      played = true;
      setPlaying(true);
    };
    const onHidden = () => {
      if (document.hidden) end('ended');
    };
    video.addEventListener('playing', onPlaying);
    document.addEventListener('visibilitychange', onHidden);

    void (async () => {
      try {
        const link = await startLive(ticketUid);
        if (done) return;
        expiry = setTimeout(() => end('ended'), link.expires_in * 1000);
        const started = await attachLive(video, link.url, () => end(played ? 'ended' : 'failed'));
        if (done) started.stop();
        else playback = started;
      } catch {
        end('failed');
      }
    })();

    return () => {
      done = true;
      clearTimeout(expiry);
      video.removeEventListener('playing', onPlaying);
      document.removeEventListener('visibilitychange', onHidden);
      playback?.stop();
    };
  }, [ticketUid, onEnd]);

  return (
    <div className="relative aspect-video w-full bg-black">
      {/* Muted and inline, or phones refuse to start it by itself. The camera has no sound. */}
      <video
        ref={ref}
        autoPlay
        muted
        playsInline
        controls
        aria-label={t('camera.liveAlt')}
        className="block h-full w-full object-contain"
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
