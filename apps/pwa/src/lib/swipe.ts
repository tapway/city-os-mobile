/** When a horizontal drag on a list row counts as a swipe. */

export type SwipeSide = 'left' | 'right';

/** A drag past this share of the row width triggers the action. */
export const SWIPE_THRESHOLD = 0.3;
/** Drags that start this close to either screen edge belong to the phone's back gesture. */
export const EDGE_GUARD_PX = 16;

export function inEdgeGuard(startX: number, viewport: number): boolean {
  return startX < EDGE_GUARD_PX || startX > viewport - EDGE_GUARD_PX;
}

export function swipeOutcome({ dx, dy, width, viewport, startX }: {
  dx: number; dy: number; width: number; viewport: number; startX: number;
}): SwipeSide | 'none' {
  if (inEdgeGuard(startX, viewport)) return 'none';
  if (Math.abs(dy) > Math.abs(dx)) return 'none';
  if (Math.abs(dx) < width * SWIPE_THRESHOLD) return 'none';
  return dx < 0 ? 'left' : 'right';
}
