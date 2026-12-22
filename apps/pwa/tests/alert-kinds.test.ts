import { describe, expect, it } from 'vitest';
import { alertSections, isActionAlert } from '../src/lib/alert-kinds';
import type { NotificationItem } from '../src/lib/notifications-api';

const item = (id: number, kind: string, created_at: string | null): NotificationItem => ({
  id, kind, created_at, ticket_uid: null, title_en: null, title_bm: null, body_en: null, body_bm: null, read_at: null,
});

describe('alert kinds', () => {
  it('isActionAlert_actionKinds_true', () => {
    for (const kind of ['approval_requested', 'sla_breached', 'supervision_requested', 'assigned', 'unrouted']) {
      expect(isActionAlert(kind), kind).toBe(true);
    }
  });

  it('isActionAlert_outcomeKinds_false', () => {
    for (const kind of ['approval_approved', 'approval_rejected', 'approval_closed', 'supervision_responded', 'something_new']) {
      expect(isActionAlert(kind), kind).toBe(false);
    }
  });
});

describe('alert sections', () => {
  const now = new Date(2026, 11, 22, 15, 0);
  const today = (h: number) => new Date(2026, 11, 22, h, 0).toISOString();
  const yesterday = new Date(2026, 11, 21, 23, 30).toISOString();

  it('alertSections_splitsTodayAndEarlier_byLocalDate', () => {
    const sections = alertSections([item(1, 'assigned', today(9)), item(2, 'assigned', yesterday), item(3, 'assigned', null)], now);
    expect(sections.map((s) => [s.key, s.items.map((i) => i.id)])).toEqual([
      ['today', [1]],
      ['earlier', [2, 3]],
    ]);
  });

  it('alertSections_putsActionFirst_thenNewestFirst', () => {
    const sections = alertSections([
      item(1, 'approval_approved', today(14)),
      item(2, 'assigned', today(8)),
      item(3, 'sla_breached', today(12)),
      item(4, 'supervision_responded', today(10)),
    ], now);
    expect(sections[0]!.items.map((i) => i.id)).toEqual([3, 2, 1, 4]);
  });

  it('alertSections_dropsEmptySection', () => {
    expect(alertSections([item(1, 'assigned', yesterday)], now).map((s) => s.key)).toEqual(['earlier']);
    expect(alertSections([], now)).toEqual([]);
  });
});
