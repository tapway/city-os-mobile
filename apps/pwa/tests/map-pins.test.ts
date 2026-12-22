import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TicketListItem } from '../src/lib/help-api';
import { directionsHref, lastWorkRole, mapParams, pinTone, rememberWorkRole, toPins } from '../src/lib/map-pins';

const now = new Date('2026-12-22T08:00:00Z');
const ticket = (p: Partial<TicketListItem>): TicketListItem =>
  ({ id: 1, ticket_uid: 'T-1', title: 'Pothole', status: 'OPEN', lat: 3.1, lng: 101.7, sla_deadline: null, ...p }) as TicketListItem;

describe('map pins', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows engineers their own open work and reviewers the review queue', () => {
    expect(mapParams('engineer')).toEqual({ status: ['ASSIGNED', 'VERIFIED', 'IN_PROGRESS'], assignee: 'me' });
    expect(mapParams('reviewer')).toEqual({ stage: 'review' });
    expect(mapParams('dispatcher')).toEqual({ open: true });
    expect(mapParams('supervisor')).toEqual({ open: true });
    expect(mapParams('operator')).toEqual({ open: true });
  });

  it('colours pins by status, overdue first', () => {
    expect(pinTone({ status: 'OPEN', sla_deadline: null }, now)).toBe('new');
    expect(pinTone({ status: 'IN_PROGRESS', sla_deadline: null }, now)).toBe('progress');
    expect(pinTone({ status: 'RESOLVED', sla_deadline: null }, now)).toBe('done');
    expect(pinTone({ status: 'IN_PROGRESS', sla_deadline: '2026-12-22T07:00:00Z' }, now)).toBe('bad');
  });

  it('drops tickets without usable coordinates', () => {
    const pins = toPins(
      [ticket({ id: 1 }), ticket({ id: 2, lat: null }), ticket({ id: 3, lat: 0, lng: 0 }), ticket({ id: 4, lat: 200 })],
      now,
    );
    expect(pins.map((p) => p.ticket.id)).toEqual([1]);
    expect(pins[0]).toMatchObject({ lat: 3.1, lng: 101.7, tone: 'new' });
  });

  it('builds a geo: link for directions', () => {
    expect(directionsHref(3.1478, 101.6953)).toBe('geo:3.1478,101.6953?q=3.1478,101.6953');
  });

  it('remembers the Work inbox only if the user still holds it', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    expect(lastWorkRole(['engineer'])).toBeUndefined();
    rememberWorkRole('reviewer');
    expect(lastWorkRole(['engineer', 'reviewer'])).toBe('reviewer');
    expect(lastWorkRole(['engineer'])).toBeUndefined();
  });
});
