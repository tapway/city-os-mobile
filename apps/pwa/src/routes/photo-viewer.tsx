import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { DetectionBox } from '../lib/detection-box';
import { BoxOverlay, useNaturalSize } from './boxed-photo';

/**
 * A photo over the whole screen, inside the app. A new tab is no use here: an
 * installed app has no tabs, and a phone may not open a blob: address in one.
 */
export function PhotoViewer({ src, alt, closeLabel, boxes = [], onClose }: {
  src: string;
  alt: string;
  closeLabel: string;
  boxes?: DetectionBox[];
  onClose: () => void;
}) {
  const { size, onLoad } = useNaturalSize();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab') e.preventDefault(); // Close is the only control
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, [onClose]);
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      data-testid="photo-viewer"
      onClick={onClose}
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black"
    >
      <img src={src} alt={alt} onLoad={onLoad} onClick={(e) => e.stopPropagation()} className="max-h-full max-w-full object-contain" />
      {size && <BoxOverlay boxes={boxes} size={size} fit="contain" />}
      <button
        ref={closeRef}
        type="button"
        aria-label={closeLabel}
        data-testid="photo-viewer-close"
        onClick={onClose}
        className="absolute right-3 flex h-12 w-12 items-center justify-center rounded-full bg-black/60 text-white"
        style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        <X size={24} aria-hidden="true" />
      </button>
    </div>,
    document.body,
  );
}
