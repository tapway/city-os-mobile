/** How far the page has been pulled down (pixels shown), 0 when this is not a pull. */
export const PULL_THRESHOLD = 64;
const PULL_LIMIT = 110;
const RESISTANCE = 0.5;

/** A pull counts only from the very top of the page and only downwards; it gets harder the further it goes. */
export function pullDistance(startY: number, currentY: number, scrollTop: number): number {
  const drag = currentY - startY;
  if (scrollTop > 0 || drag <= 0) return 0;
  return Math.min(PULL_LIMIT, drag * RESISTANCE);
}

export function shouldRefresh(distance: number): boolean {
  return distance >= PULL_THRESHOLD;
}
