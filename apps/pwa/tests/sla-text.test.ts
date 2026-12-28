import { describe, expect, it } from 'vitest';
import { slaInfo } from '../src/lib/sla-text';

const now = new Date('2026-12-22T02:00:00Z');

describe('slaInfo: overdue or due-in text for open tickets', () => {
  it('counts down to the deadline', () => {
    expect(slaInfo('2026-12-22T02:45:00Z', 'OPEN', now)).toEqual({ late: false, span: '45m' });
    expect(slaInfo('2026-12-22T04:05:00Z', 'IN_PROGRESS', now)).toEqual({ late: false, span: '2h 5m' });
    expect(slaInfo('2026-12-25T05:00:00Z', 'ASSIGNED', now)).toEqual({ late: false, span: '3d 3h' });
  });

  it('counts how late a ticket is', () => {
    expect(slaInfo('2026-12-22T01:35:00Z', 'OPEN', now)).toEqual({ late: true, span: '25m' });
  });

  it('reads a time without a zone as UTC', () => {
    expect(slaInfo('2026-12-22T02:45:00', 'OPEN', now)).toEqual({ late: false, span: '45m' });
  });

  it('gives nothing for done tickets, no deadline or a bad date', () => {
    expect(slaInfo('2026-12-22T01:00:00Z', 'RESOLVED', now)).toBeNull();
    expect(slaInfo('2026-12-22T01:00:00Z', 'CLOSED', now)).toBeNull();
    expect(slaInfo(null, 'OPEN', now)).toBeNull();
    expect(slaInfo('soon', 'OPEN', now)).toBeNull();
  });
});
