import { describe, it, expect } from 'vitest';
import { dockHidden } from '../src/lib/dock-scroll';

describe('dockHidden: hides on scroll down, shows on scroll up and at the top', () => {
  it('hides after scrolling down 8 px or more past 64 px', () => {
    expect(dockHidden(60, 80, false)).toBe(true);
    expect(dockHidden(100, 120, false)).toBe(true);
  });

  it('stays visible while still within the top 64 px', () => {
    expect(dockHidden(20, 60, false)).toBe(false);
  });

  it('ignores moves under 8 px', () => {
    expect(dockHidden(100, 107, false)).toBe(false);
    expect(dockHidden(100, 93, true)).toBe(true);
  });

  it('shows on any scroll up of 8 px', () => {
    expect(dockHidden(300, 292, true)).toBe(false);
  });

  it('always shows at the top', () => {
    expect(dockHidden(10, 0, true)).toBe(false);
    expect(dockHidden(4, 0, true)).toBe(false);
  });
});
