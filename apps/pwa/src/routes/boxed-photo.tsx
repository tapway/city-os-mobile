import { useState } from 'react';
import { drawable, padded, type DetectionBox, type Size } from '../lib/detection-box';

/**
 * The outlines alone. The viewBox is the full-size picture, and `fit` must match
 * the picture's object-fit, so both scale and crop the same way.
 */
export function BoxOverlay({ boxes, size, fit }: { boxes: DetectionBox[]; size: Size; fit: 'cover' | 'contain' }) {
  const shown = drawable(boxes, size);
  if (shown.length === 0) return null;
  const line = fit === 'cover' ? 1.25 : 2.5; // thinner on the small preview, or it hides a small pothole
  return (
    <svg
      aria-hidden="true"
      data-testid="detection-box"
      viewBox={`0 0 ${size.width} ${size.height}`}
      preserveAspectRatio={fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'}
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {shown.map((b, i) => {
        const r = padded(b, size);
        return (
          <g key={i} fill="none">
            {/* dark under bright: readable on wet road and on white paint */}
            <rect {...r} stroke="#000" strokeOpacity={0.7} strokeWidth={line * 2} vectorEffect="non-scaling-stroke" />
            <rect {...r} stroke="#ff3b30" strokeWidth={line} vectorEffect="non-scaling-stroke" />
          </g>
        );
      })}
    </svg>
  );
}

/** The picture's real size, known once it has loaded. */
export function useNaturalSize() {
  const [size, setSize] = useState<Size | null>(null);
  const onLoad = (e: { currentTarget: HTMLImageElement }) => {
    const { naturalWidth: width, naturalHeight: height } = e.currentTarget;
    if (width && height) setSize({ width, height });
  };
  return { size, onLoad };
}
