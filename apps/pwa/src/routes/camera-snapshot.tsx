import { useCallback, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Camera, Play, RefreshCw, Square } from 'lucide-react';
import { Block, BlockTitle, Button } from 'konsta/react';
import { getSnapshot } from '../lib/help-api';
import { canWatchLive } from '../lib/live-video';
import { LiveVideo } from './live-video';
import { formatTime } from '../i18n/format';
import { useLang } from '../i18n/react';

export const SNAPSHOT_STALE_MS = 60_000;

export function snapshotQuery(id: number) {
  return {
    queryKey: ['snapshot', id] as const,
    queryFn: () => getSnapshot(id),
    staleTime: SNAPSHOT_STALE_MS,
    retry: false,
  };
}

/** The section title, with room for a button on the right, above the picture's top right corner. */
function CameraTitle({ action }: { action?: ReactNode }) {
  const { t } = useLang();
  return (
    <BlockTitle className="flex items-center justify-between gap-2">
      <span className="inline-flex items-center gap-2">
        <Camera size={18} aria-hidden="true" />
        {t('camera.title')}
      </span>
      {action}
    </BlockTitle>
  );
}

interface ViewProps {
  /** Data URL of the still, or null while loading or when the camera is offline. */
  src: string | null;
  failed: boolean;
  busy: boolean;
  /** When the still was fetched, as an ISO string. */
  takenAt: string | null;
  onRefresh: () => void;
  /** Given when the camera can be watched live. */
  onWatchLive?: () => void;
  /** Why live video is not showing any more. */
  liveNotice?: string | null;
}

/** Presentational: a still image from the ticket's camera, with a way into live video. */
export function CameraSnapshotView({ src, failed, busy, takenAt, onRefresh, onWatchLive, liveNotice }: ViewProps) {
  const { t } = useLang();
  const time = formatTime(takenAt);
  const offline = failed && !busy; // the offline message has its own Try Again
  return (
    <>
      <CameraTitle
        action={!offline && (
          <Button inline tonal small rounded className="!h-11 shrink-0 gap-1 !px-4" onClick={onRefresh} disabled={busy} data-testid="camera-refresh">
            <RefreshCw size={16} aria-hidden="true" />
            {t('camera.refresh')}
          </Button>
        )}
      />
      <Block strong inset className="!p-0 overflow-hidden" data-testid="camera-card">
        {offline ? (
          <div className="flex items-center justify-between gap-3 p-4">
            <span className="inline-flex items-center gap-2 text-sm" role="status">
              <AlertCircle size={18} aria-hidden="true" className="ink-bad shrink-0" />
              {t('camera.offline')}
            </span>
            <Button inline tonal small rounded className="!h-11 shrink-0 whitespace-nowrap !px-4" onClick={onRefresh} data-testid="camera-retry">
              {t('camera.tryAgain')}
            </Button>
          </div>
        ) : (
          <>
            <div className="relative aspect-video w-full">
              {busy || !src ? (
                <div className="skeleton h-full w-full" role="img" aria-label={t('camera.loading')} />
              ) : (
                <img src={src} alt={t('camera.alt')} className="block h-full w-full object-cover" />
              )}
              {time && !busy && src && (
                <span className="num absolute left-2 top-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white">
                  {time}
                </span>
              )}
            </div>
            <p className="p-4 text-sm ink-muted">{time ? t('camera.takenAt', { time }) : ''}</p>
          </>
        )}
        {(onWatchLive || liveNotice) && (
          <div className="px-4 pb-4">
            {liveNotice && <p className="pb-3 text-sm ink-muted" role="status">{liveNotice}</p>}
            {onWatchLive && (
              <Button tonal rounded className="!h-11 gap-2" onClick={onWatchLive} data-testid="camera-live">
                <Play size={16} aria-hidden="true" />
                {t('camera.watchLive')}
              </Button>
            )}
          </div>
        )}
      </Block>
    </>
  );
}

/** The ticket's camera: a still, and live video on request. Render only when the ticket has a camera. */
export function CameraCard({ ticketId, ticketUid, cameraId }: { ticketId: number; ticketUid: string; cameraId: string }) {
  const { t } = useLang();
  const q = useQuery(snapshotQuery(ticketId));
  const [live, setLive] = useState(false);
  const [notice, setNotice] = useState<'camera.liveFailed' | 'camera.liveEnded' | null>(null);
  const onEnd = useCallback((reason: 'failed' | 'ended') => {
    setLive(false);
    setNotice(reason === 'failed' ? 'camera.liveFailed' : 'camera.liveEnded');
  }, []);
  const watch = () => {
    setNotice(null);
    setLive(true);
  };

  if (live) {
    return (
      <>
        <CameraTitle />
        <Block strong inset className="!p-0 overflow-hidden" data-testid="camera-card">
          <LiveVideo ticketUid={ticketUid} onEnd={onEnd} />
          <div className="p-4">
            <Button tonal rounded className="!h-11 gap-2" onClick={() => setLive(false)} data-testid="camera-live-stop">
              <Square size={16} aria-hidden="true" />
              {t('camera.stopLive')}
            </Button>
          </div>
        </Block>
      </>
    );
  }
  return (
    <CameraSnapshotView
      src={q.data?.snapshot ?? null}
      failed={q.isError}
      busy={q.isFetching}
      takenAt={q.dataUpdatedAt ? new Date(q.dataUpdatedAt).toISOString() : null}
      onRefresh={() => void q.refetch()}
      onWatchLive={canWatchLive(cameraId) ? watch : undefined}
      liveNotice={notice && t(notice)}
    />
  );
}
