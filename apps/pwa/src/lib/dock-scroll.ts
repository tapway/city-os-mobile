/** Moves smaller than this are jitter and leave the dock as it is. */
const STEP = 8;
/** Near the top the dock always shows. */
const TOP = 64;

/** Whether the dock is hidden after the page scrolls from prevY to y. */
export function dockHidden(prevY: number, y: number, hidden: boolean): boolean {
  if (y <= TOP) return false;
  if (Math.abs(y - prevY) < STEP) return hidden;
  return y > prevY;
}

export { STEP as DOCK_STEP };
