import { useEffect, useState } from 'react';

/** Whole seconds still to wait, rounded up, so it reads 5, 4, 3, 2, 1. */
export function secondsLeft(ms: number, elapsed: number) {
  return Math.max(0, Math.ceil((ms - elapsed) / 1000));
}

/**
 * A ring beside Undo that drains from full to empty over the hold time, with
 * the seconds left in the middle. Remount it (key) to restart.
 */
export function UndoRing({ ms }: { ms: number }) {
  const [left, setLeft] = useState(() => secondsLeft(ms, 0));

  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => setLeft(secondsLeft(ms, Date.now() - start)), 200);
    return () => window.clearInterval(timer);
  }, [ms]);

  return (
    <span data-testid="verify-undo-ring" className="undo-ring" aria-hidden="true">
      <svg viewBox="0 0 28 28" width="28" height="28">
        <circle className="undo-ring-track" cx="14" cy="14" r="12" pathLength={100} />
        <circle className="undo-ring-arc" cx="14" cy="14" r="12" pathLength={100} style={{ animationDuration: `${ms}ms` }} />
      </svg>
      <span className="undo-ring-digit">{left}</span>
    </span>
  );
}
