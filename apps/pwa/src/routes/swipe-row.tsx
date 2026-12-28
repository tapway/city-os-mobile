/**
 * A list row that can be swiped left or right.
 *
 * touch-action: pan-y leaves vertical scrolling to the browser, so only
 * horizontal drags reach the handlers. Behind the row sits the colour and label
 * of the action on the side being revealed. A tap after a drag is swallowed so
 * a swipe never also opens the row.
 */
import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { inEdgeGuard, swipeOutcome, type SwipeSide } from '../lib/swipe';

export interface SwipeAction {
  label: string;
  tone: 'ok' | 'bad' | 'neutral';
}

export interface SwipeRowProps {
  left?: SwipeAction;
  right?: SwipeAction;
  onSwipe: (side: SwipeSide) => void;
  disabled?: boolean;
  children: ReactNode;
}

const DRAG_SLOP_PX = 8;

export function SwipeRow({ left, right, onSwipe, disabled, children }: SwipeRowProps) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const dragged = useRef(false);
  const [dx, setDx] = useState(0);

  const reset = () => { start.current = null; setDx(0); };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    // A drag from either screen edge is the phone's back gesture: the row stays put.
    if (disabled || e.button !== 0 || inEdgeGuard(e.clientX, window.innerWidth)) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    dragged.current = false;
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    let move = e.clientX - s.x;
    if (Math.abs(move) < Math.abs(e.clientY - s.y)) return;
    // Only drag toward a side that has an action.
    if ((move < 0 && !left) || (move > 0 && !right)) move = 0;
    if (Math.abs(move) > DRAG_SLOP_PX) dragged.current = true;
    setDx(move);
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const side = swipeOutcome({ dx: e.clientX - s.x, dy: e.clientY - s.y, width: e.currentTarget.offsetWidth, viewport: window.innerWidth, startX: s.x });
    reset();
    if ((side === 'left' && left) || (side === 'right' && right)) onSwipe(side);
  };

  const shown = dx < 0 ? left : dx > 0 ? right : undefined;

  return (
    <div className="swipe-row" data-testid="swipe-row" data-disabled={disabled ? 'true' : undefined}>
      {shown && (
        <div aria-hidden="true" className={`swipe-under swipe-under-${shown.tone} ${dx < 0 ? 'justify-end' : 'justify-start'}`}>
          {shown.label}
        </div>
      )}
      <div
        className={`swipe-front${dx === 0 ? ' swipe-front-rest' : ''}`}
        style={dx ? { transform: `translateX(${dx}px)` } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={reset}
        onClickCapture={(e) => {
          if (dragged.current) { e.preventDefault(); e.stopPropagation(); dragged.current = false; }
        }}
      >
        {children}
      </div>
    </div>
  );
}
