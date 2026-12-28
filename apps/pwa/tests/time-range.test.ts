import { describe, expect, it } from 'vitest';
import { TIME_RANGES, inRange, startOfDayKL } from '../src/lib/time-range';
import type { TicketListItem } from '../src/lib/help-api';
import { en } from '../src/i18n/en';
import { ms } from '../src/i18n/ms';

const t = (created_at: string | null, status = 'OPEN') => ({ created_at, status }) as TicketListItem;

// 22 Dec 2026, 10:00 in Kuala Lumpur (02:00 UTC).
const now = new Date('2026-12-22T02:00:00Z');

describe('time-range: today, backlog, 7 and 30 days in Kuala Lumpur time', () => {
  it('takes the start of day in Kuala Lumpur', () => {
    expect(startOfDayKL(now).toISOString()).toBe('2026-12-21T16:00:00.000Z');
    // 23:30 UTC on 21 Dec is already 07:30 on 22 Dec in Kuala Lumpur.
    expect(startOfDayKL(new Date('2026-12-21T23:30:00Z')).toISOString()).toBe('2026-12-21T16:00:00.000Z');
  });

  it('Today includes 00:00 and excludes 23:59 the day before', () => {
    expect(inRange(t('2026-12-22T00:00:00+08:00'), 'today', now)).toBe(true);
    expect(inRange(t('2026-12-21T23:59:00+08:00'), 'today', now)).toBe(false);
  });

  it('reads a time without a zone as UTC, as City Help stores it', () => {
    expect(inRange(t('2026-12-21T16:00:00'), 'today', now)).toBe(true);
    expect(inRange(t('2026-12-21T15:59:00'), 'today', now)).toBe(false);
  });

  it('Backlog is open and created before today', () => {
    expect(inRange(t('2026-12-20T09:00:00+08:00'), 'backlog', now)).toBe(true);
    expect(inRange(t('2026-12-20T09:00:00+08:00', 'IN_PROGRESS'), 'backlog', now)).toBe(true);
    expect(inRange(t('2026-12-20T09:00:00+08:00', 'CLOSED'), 'backlog', now)).toBe(false);
    expect(inRange(t('2026-12-20T09:00:00+08:00', 'RESOLVED'), 'backlog', now)).toBe(false);
    expect(inRange(t('2026-12-22T08:00:00+08:00'), 'backlog', now)).toBe(false);
  });

  it('Last 7 Days and Last 30 Days count back from now', () => {
    expect(inRange(t('2026-12-15T02:00:00Z'), '7d', now)).toBe(true);
    expect(inRange(t('2026-12-15T01:59:00Z'), '7d', now)).toBe(false);
    expect(inRange(t('2026-11-22T02:00:00Z'), '30d', now)).toBe(true);
    expect(inRange(t('2026-11-22T01:59:00Z'), '30d', now)).toBe(false);
  });

  it('a missing or unreadable created_at passes only All Time', () => {
    for (const bad of [null, 'not a date']) {
      expect(inRange(t(bad), 'all', now)).toBe(true);
      for (const r of ['today', 'backlog', '7d', '30d'] as const) expect(inRange(t(bad), r, now)).toBe(false);
    }
  });

  it('lists the ranges in order with labels in English and Malay', () => {
    expect(TIME_RANGES.map((r) => r.id)).toEqual(['all', 'today', 'backlog', '7d', '30d']);
    for (const r of TIME_RANGES) {
      expect(en[r.labelKey], r.labelKey).toBeTruthy();
      expect(ms[r.labelKey], r.labelKey).toBeTruthy();
    }
  });
});
