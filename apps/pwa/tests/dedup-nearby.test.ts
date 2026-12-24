import { describe, expect, it } from 'vitest';
import { dedupKey, nearbyDuplicate } from '../src/lib/dedup-nearby';

const m = (uid: string, d: number, title: string | null = 'Pothole') => ({ ticket_uid: uid, title, status: 'OPEN', distance_m: d, created_at: null });

describe('nearby duplicate', () => {
  it('picks the closest match within 50 m', () => {
    expect(nearbyDuplicate({ is_duplicate: true, matches: [m('A', 40), m('B', 12), m('C', 80)] })?.ticket_uid).toBe('B');
  });
  it('ignores matches further than 50 m', () => {
    expect(nearbyDuplicate({ is_duplicate: true, matches: [m('C', 51)] })).toBeNull();
  });
  it('shows nothing without matches or a result', () => {
    expect(nearbyDuplicate({ is_duplicate: false, matches: [] })).toBeNull();
    expect(nearbyDuplicate({ is_duplicate: true, matched_ticket_uid: 'X' })).toBeNull();
    expect(nearbyDuplicate(undefined)).toBeNull();
  });
  it('checks only with a type and a location', () => {
    expect(dedupKey('', 3.1, 101.7)).toBeNull();
    expect(dedupKey('POTHOLE', null, 101.7)).toBeNull();
    expect(dedupKey('POTHOLE', 3.14873, 101.70591)).toEqual({ code: 'POTHOLE', lat: 3.14873, lng: 101.70591 });
  });
});
