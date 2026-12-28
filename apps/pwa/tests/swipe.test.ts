import { describe, expect, it } from 'vitest';
import { inEdgeGuard, swipeOutcome } from '../src/lib/swipe';

const width = 400; // threshold is 30%: 120 px
const viewport = 412;

describe('swipeOutcome', () => {
  it('mostlyVertical_none', () => {
    expect(swipeOutcome({ dx: 200, dy: 250, width, viewport, startX: 100 })).toBe('none');
  });

  it('shortDrag_none', () => {
    expect(swipeOutcome({ dx: 119, dy: 0, width, viewport, startX: 100 })).toBe('none');
    expect(swipeOutcome({ dx: -119, dy: 0, width, viewport, startX: 300 })).toBe('none');
  });

  it('leftPastThreshold_left', () => {
    expect(swipeOutcome({ dx: -120, dy: 10, width, viewport, startX: 300 })).toBe('left');
  });

  it('rightPastThreshold_right', () => {
    expect(swipeOutcome({ dx: 150, dy: -20, width, viewport, startX: 100 })).toBe('right');
  });

  it('startsAtScreenEdge_none', () => {
    expect(swipeOutcome({ dx: 200, dy: 0, width, viewport, startX: 10 })).toBe('none');
  });

  it('startsAtRightScreenEdge_none', () => {
    expect(swipeOutcome({ dx: -200, dy: 0, width, viewport, startX: 400 })).toBe('none');
  });

  it('inEdgeGuard_bothEdges', () => {
    expect(inEdgeGuard(10, viewport)).toBe(true);
    expect(inEdgeGuard(400, viewport)).toBe(true);
    expect(inEdgeGuard(200, viewport)).toBe(false);
  });
});
