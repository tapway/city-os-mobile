import { describe, expect, it } from 'vitest';
import { isRead, markRead, markTicketRead, markUnread, unreadActionCount } from '../src/lib/alert-reads';
import type { NotificationItem } from '../src/lib/notifications-api';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => { data.delete(k); },
    setItem: (k, v) => { data.set(k, String(v)); },
  };
}

const item = (id: number, kind = 'assigned', ticket_uid: string | null = null, read_at: string | null = null): NotificationItem => ({
  id, kind, ticket_uid, read_at, created_at: null, title_en: null, title_bm: null, body_en: null, body_bm: null,
});

describe('alert read store', () => {
  it('isRead_newAlert_false', () => {
    expect(isRead('alice', item(1), memoryStorage())).toBe(false);
  });

  it('markRead_thenIsRead_true', () => {
    const s = memoryStorage();
    markRead('alice', [1], s);
    expect(isRead('alice', item(1), s)).toBe(true);
  });

  it('markUnread_afterRead_false', () => {
    const s = memoryStorage();
    markRead('alice', [1], s);
    markUnread('alice', [1], s);
    expect(isRead('alice', item(1), s)).toBe(false);
  });

  it('markTicketRead_marksEveryAlertOfThatTicket', () => {
    const s = memoryStorage();
    const items = [item(1, 'assigned', 'T-1'), item(2, 'sla_breached', 'T-1'), item(3, 'assigned', 'T-2')];
    markTicketRead('alice', items, 'T-1', s);
    expect(items.map((i) => isRead('alice', i, s))).toEqual([true, true, false]);
  });

  it('store_isPerUsername', () => {
    const s = memoryStorage();
    markRead('Alice', [1], s);
    expect(isRead('alice', item(1), s)).toBe(true);
    expect(isRead('bob', item(1), s)).toBe(false);
  });

  it('store_keepsNewest500Ids', () => {
    const s = memoryStorage();
    markRead('alice', Array.from({ length: 600 }, (_, i) => i + 1), s);
    expect(isRead('alice', item(1), s)).toBe(false);
    expect(isRead('alice', item(101), s)).toBe(true);
    expect(isRead('alice', item(600), s)).toBe(true);
    expect(JSON.parse(s.getItem('cityos.alerts.read.alice')!)).toHaveLength(500);
  });

  it('corruptStorage_readsAsEmpty', () => {
    const s = memoryStorage();
    s.setItem('cityos.alerts.read.alice', '{not json');
    expect(isRead('alice', item(1), s)).toBe(false);
    markRead('alice', [1], s);
    expect(isRead('alice', item(1), s)).toBe(true);
  });

  it('unreadActionCount_ignoresOutcomeAndReadAlerts', () => {
    const s = memoryStorage();
    const items = [
      item(1, 'assigned'),
      item(2, 'sla_breached', null, '2026-12-22T00:00:00Z'), // read by a colleague on City Help: still counts
      item(3, 'approval_approved'),
      item(4, 'unrouted'),
    ];
    markRead('alice', [4], s);
    expect(unreadActionCount('alice', items, s)).toBe(2);
  });

  it('markTicketRead_fromTicketPage_clearsBadgeCount', () => {
    const s = memoryStorage();
    const items = [item(1, 'assigned', 'T-1'), item(2, 'sla_breached', 'T-1'), item(3, 'unrouted', 'T-2')];
    expect(unreadActionCount('alice', items, s)).toBe(3);
    markTicketRead('alice', items, 'T-1', s);
    expect(unreadActionCount('alice', items, s)).toBe(1);
  });

  it('noUser_countsEverythingUnread', () => {
    expect(unreadActionCount(null, [item(1)], memoryStorage())).toBe(1);
  });
});
