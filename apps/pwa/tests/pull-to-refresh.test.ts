import { describe, expect, it } from 'vitest';
import { PULL_THRESHOLD, pullDistance, shouldRefresh } from '../src/lib/pull-to-refresh';

describe('pull down to refresh', () => {
  it('only starts when the page is scrolled to the very top', () => {
    expect(pullDistance(100, 220, 0)).toBeGreaterThan(0);
    expect(pullDistance(100, 220, 1)).toBe(0);
    expect(pullDistance(100, 220, 300)).toBe(0);
  });

  it('ignores a drag upwards or no movement', () => {
    expect(pullDistance(200, 150, 0)).toBe(0);
    expect(pullDistance(200, 200, 0)).toBe(0);
  });

  it('gets harder to pull the further it goes, and stops at a limit', () => {
    expect(pullDistance(0, 100, 0)).toBeLessThan(100);
    expect(pullDistance(0, 5000, 0)).toBe(pullDistance(0, 9000, 0));
  });

  it('refreshes only after a deliberate pull', () => {
    expect(shouldRefresh(PULL_THRESHOLD - 1)).toBe(false);
    expect(shouldRefresh(PULL_THRESHOLD)).toBe(true);
  });
});
