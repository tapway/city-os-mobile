import { describe, expect, it } from 'vitest';
import { formatCoords } from '../src/lib/coords';

describe('formatCoords', () => {
  it('shows 4 decimal places (about 11 m)', () => {
    expect(formatCoords(3.148732, 101.705911)).toBe('3.1487, 101.7059');
  });
  it('keeps the sign and pads short values', () => {
    expect(formatCoords(-1.5, 100)).toBe('-1.5000, 100.0000');
  });
});
