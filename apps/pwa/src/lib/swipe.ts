/** When a horizontal drag on a list row counts as a swipe. */

export type SwipeSide = 'left' | 'right';

/** A drag past this share of the row width triggers the action. */
export const SWIPE_THRESHOLD = 0.3;
/** Drags that start this close to the screen edge belong to the phone's back gesture. */
export const EDGE_GUARD_PX = 16;

export function swipeOutcome({ dx, dy, width, startX }: { dx: number; dy: number; width: number; startX: number }): SwipeSide | 'none' {
  if (startX < EDGE_GUARD_PX) return 'none';
  if (Math.abs(dy) > Math.abs(dx)) return 'none';
  if (Math.abs(dx) < width * SWIPE_THRESHOLD) return 'none';
  return dx < 0 ? 'left' : 'right';
}
