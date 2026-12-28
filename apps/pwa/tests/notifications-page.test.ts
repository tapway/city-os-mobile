import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AlertList } from '../src/routes/alert-list';
import { alertSections } from '../src/lib/alert-kinds';
import type { NotificationItem } from '../src/lib/notifications-api';

const now = new Date(2026, 11, 22, 15, 0);
const item = (id: number, kind: string, created: Date, read_at: string | null = null): NotificationItem => ({
  id, kind, ticket_uid: `T-${id}`, title_en: `Alert ${id}`, title_bm: null, body_en: null, body_bm: null,
  created_at: created.toISOString(), read_at,
});
const items = [
  item(1, 'approval_approved', new Date(2026, 11, 22, 14, 0)),
  item(2, 'assigned', new Date(2026, 11, 22, 9, 0), '2026-12-22T01:00:00Z'),
  item(3, 'sla_breached', new Date(2026, 11, 20, 9, 0)),
];

const render = (isRead: (i: NotificationItem) => boolean) =>
  renderToStaticMarkup(createElement(AlertList, { sections: alertSections(items, now), isRead, onOpen: () => {}, onSwipe: () => {} }));

describe('AlertList', () => {
  it('alertList_rendersTodayThenEarlier', () => {
    const html = render(() => false);
    const today = html.indexOf('data-testid="alerts-section-today"');
    const earlier = html.indexOf('data-testid="alerts-section-earlier"');
    expect(today).toBeGreaterThan(-1);
    expect(earlier).toBeGreaterThan(today);
    expect(html.indexOf('Alert 2')).toBeLessThan(html.indexOf('Alert 1'));
    expect(html.indexOf('Alert 1')).toBeLessThan(earlier);
    expect(html.indexOf('Alert 3')).toBeGreaterThan(earlier);
  });

  it('alertList_marksActionRows', () => {
    const html = render(() => false);
    expect((html.match(/data-action="true"/g) ?? []).length).toBe(2);
    expect((html.match(/Needs Action/g) ?? []).length).toBe(2);
  });

  it('alertList_unreadDotFollowsLocalStore', () => {
    // Alert 2 carries read_at from City Help (a colleague read it) but this officer has not.
    const html = render((i) => i.id === 3);
    expect((html.match(/data-testid="notification-unread-dot"/g) ?? []).length).toBe(2);
    expect((html.match(/Needs Action/g) ?? []).length).toBe(1);
  });

  it('alertRow_isWrappedInSwipeRow', () => {
    const html = render(() => false);
    expect((html.match(/data-testid="swipe-row"/g) ?? []).length).toBe(3);
  });
});
