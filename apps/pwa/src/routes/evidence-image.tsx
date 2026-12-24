import { useCallback, useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { defaultEvidenceDeps, evidenceSource, loadEvidenceImage, type EvidenceImageDeps } from '../lib/evidence-image';
import { storageUrl } from '../lib/help-api';
import { useLang } from '../i18n/react';
import type { DetectionBox } from '../lib/detection-box';
import { BoxOverlay, useNaturalSize } from './boxed-photo';
import { PhotoViewer } from './photo-viewer';

const NO_BOXES: DetectionBox[] = [];

export type EvidenceThumbState =
  | { status: 'loading' }
  | { status: 'ready'; src: string }
  | { status: 'unavailable'; retryable: boolean };

const BOX_STYLE = {
  width: 84, height: 84, borderRadius: 2, border: '1px solid var(--border)', boxSizing: 'border-box' as const,
};

/** One evidence thumbnail: the photo, a loading box, or a tap-to-retry "Photo not available" box. */
export function EvidenceThumbView({
  state, alt, openLabel, unavailable, retry, boxes = NO_BOXES, onRetry, onOpen, onError,
}: {
  state: EvidenceThumbState;
  alt: string;
  openLabel: string;
  unavailable: string;
  retry: string;
  boxes?: DetectionBox[];
  onRetry: () => void;
  onOpen?: () => void;
  onError?: () => void;
}) {
  const { size, onLoad } = useNaturalSize();
  if (state.status === 'ready') {
    return (
      <button type="button" aria-label={openLabel} aria-haspopup="dialog" onClick={onOpen} data-testid="evidence-open" className="relative cursor-pointer">
        <img src={state.src} alt={alt} onLoad={onLoad} onError={onError} style={{ ...BOX_STYLE, objectFit: 'cover', display: 'block' }} />
        {size && <BoxOverlay boxes={boxes} size={size} fit="cover" />}
      </button>
    );
  }
  if (state.status === 'loading') {
    return <div aria-busy="true" data-testid="evidence-loading" style={{ ...BOX_STYLE, background: 'var(--glass-weak)' }} />;
  }
  return (
    <button
      type="button"
      onClick={onRetry}
      data-testid="evidence-unavailable"
      style={{
        ...BOX_STYLE, minHeight: 84, height: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', gap: 4, padding: 4, textAlign: 'center', cursor: 'pointer',
        background: 'var(--glass-weak)', color: 'var(--ink-dim)', fontSize: 12, lineHeight: 1.2,
      }}
    >
      <ImageOff size={18} aria-hidden="true" />
      <span>{unavailable}</span>
      <span style={{ color: 'var(--cyan)' }}>{retry}</span>
    </button>
  );
}

/**
 * A stored evidence photo. Jira-imported photos sit behind the bearer token, so
 * they are fetched and shown from a blob: URL. A failure ends in a placeholder
 * that can be tapped to retry; a transient failure (offline, 5xx, timeout) also
 * retries once by itself when the device comes back online.
 */
export function EvidenceImage({ url, boxes, deps = defaultEvidenceDeps }: { url: string; boxes?: DetectionBox[]; deps?: EvidenceImageDeps }) {
  const { t } = useLang();
  const [state, setState] = useState<EvidenceThumbState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    if (evidenceSource(url) === 'direct') {
      setState({ status: 'ready', src: storageUrl(url) });
      return;
    }
    setState({ status: 'loading' });
    void loadEvidenceImage(url, deps).then((result) => {
      if (result.status === 'ready') {
        if (cancelled) {
          deps.revokeObjectURL(result.src); // arrived after unmount / url change
          return;
        }
        objectUrl = result.src;
      } else if (cancelled) {
        return;
      }
      setState(result);
    });
    return () => {
      cancelled = true;
      if (objectUrl) deps.revokeObjectURL(objectUrl);
    };
  }, [url, attempt, deps]);

  const retryable = state.status === 'unavailable' && state.retryable;
  useEffect(() => {
    if (!retryable) return;
    const onOnline = () => setAttempt((n) => n + 1);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [retryable]);

  return (
    <>
      <EvidenceThumbView
        state={state}
        alt={t('detail.evidenceAlt')}
        openLabel={t('detail.openPhoto')}
        unavailable={t('detail.photoUnavailable')}
        retry={t('detail.photoRetry')}
        boxes={boxes}
        onRetry={() => setAttempt((n) => n + 1)}
        onOpen={() => setOpen(true)}
        onError={() => setState({ status: 'unavailable', retryable: false })}
      />
      {open && state.status === 'ready' && (
        <PhotoViewer src={state.src} alt={t('detail.evidenceAlt')} closeLabel={t('detail.closePhoto')} boxes={boxes} onClose={close} />
      )}
    </>
  );
}
