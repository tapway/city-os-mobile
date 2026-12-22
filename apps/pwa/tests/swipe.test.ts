import { describe, expect, it } from 'vitest';
import { swipeOutcome } from '../src/lib/swipe';

const width = 400; // threshold is 30%: 120 px

describe('swipeOutcome', () => {
  it('mostlyVertical_none', () => {
    expect(swipeOutcome({ dx: 200, dy: 250, width, startX: 100 })).toBe('none');
  });

  it('shortDrag_none', () => {
    expect(swipeOutcome({ dx: 119, dy: 0, width, startX: 100 })).toBe('none');
    expect(swipeOutcome({ dx: -119, dy: 0, width, startX: 300 })).toBe('none');
  });

  it('leftPastThreshold_left', () => {
    expect(swipeOutcome({ dx: -120, dy: 10, width, startX: 300 })).toBe('left');
  });

  it('rightPastThreshold_right', () => {
    expect(swipeOutcome({ dx: 150, dy: -20, width, startX: 100 })).toBe('right');
  });

  it('startsAtScreenEdge_none', () => {
    expect(swipeOutcome({ dx: 200, dy: 0, width, startX: 10 })).toBe('none');
  });
});
