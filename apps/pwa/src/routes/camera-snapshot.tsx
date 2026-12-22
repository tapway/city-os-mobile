import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Camera, RefreshCw } from 'lucide-react';
import { Block, BlockTitle, Button } from 'konsta/react';
import { getSnapshot } from '../lib/help-api';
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

interface ViewProps {
  cameraId: string;
  /** Data URL of the still, or null while loading or when the camera is offline. */
  src: string | null;
  failed: boolean;
  busy: boolean;
  /** When the still was fetched, as an ISO string. */
  takenAt: string | null;
  onRefresh: () => void;
}

/** Presentational: a still image from the ticket's camera. No live video. */
export function CameraSnapshotView({ cameraId, src, failed, busy, takenAt, onRefresh }: ViewProps) {
  const { t } = useLang();
  const time = formatTime(takenAt);
  return (
    <>
      <BlockTitle className="flex items-center gap-2">
        <Camera size={18} aria-hidden="true" />
        {t('camera.title')} · <span className="num">{cameraId}</span>
      </BlockTitle>
      <Block strong inset className="!p-0 overflow-hidden" data-testid="camera-card">
        {failed && !busy ? (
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
                <img src={src} alt={t('camera.alt', { camera: cameraId })} className="block h-full w-full object-cover" />
              )}
              {time && !busy && src && (
                <span className="num absolute left-2 top-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white">
                  {cameraId} · {time}
                </span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 p-4">
              <span className="text-sm ink-muted">{time ? t('camera.takenAt', { time }) : ''}</span>
              <Button inline tonal small rounded className="!h-11 shrink-0 gap-1 !px-4" onClick={onRefresh} disabled={busy} data-testid="camera-refresh">
                <RefreshCw size={16} aria-hidden="true" />
                {t('camera.refresh')}
              </Button>
            </div>
          </>
        )}
      </Block>
    </>
  );
}

/** The ticket's camera still. Render only when the ticket has a camera. */
export function CameraCard({ ticketId, cameraId }: { ticketId: number; cameraId: string }) {
  const q = useQuery(snapshotQuery(ticketId));
  return (
    <CameraSnapshotView
      cameraId={cameraId}
      src={q.data?.snapshot ?? null}
      failed={q.isError}
      busy={q.isFetching}
      takenAt={q.dataUpdatedAt ? new Date(q.dataUpdatedAt).toISOString() : null}
      onRefresh={() => void q.refetch()}
    />
  );
}
