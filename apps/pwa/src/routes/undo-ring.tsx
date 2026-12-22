/** A ring beside Undo that drains from full to empty over the hold time. Remount it (key) to restart. */
export function UndoRing({ ms }: { ms: number }) {
  return (
    <svg data-testid="verify-undo-ring" className="undo-ring" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <circle className="undo-ring-track" cx="10" cy="10" r="8" pathLength={100} />
      <circle className="undo-ring-arc" cx="10" cy="10" r="8" pathLength={100} style={{ animationDuration: `${ms}ms` }} />
    </svg>
  );
}
