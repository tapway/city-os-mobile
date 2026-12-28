/**
 * Which alerts ask the officer to act, and how the Alerts list is grouped.
 *
 * Action alerts count on the badge and sort first; outcome alerts (approved,
 * rejected, closed, answered) are kept for the record but never nag.
 */
import type { NotificationItem } from './notifications-api';

export const ACTION_KINDS: ReadonlySet<string> = new Set([
  'approval_requested',
  'sla_breached',
  'supervision_requested',
  'assigned',
  'unrouted',
]);

export function isActionAlert(kind: string): boolean {
  return ACTION_KINDS.has(kind);
}

export type AlertSectionKey = 'today' | 'earlier';

const time = (i: NotificationItem) => (i.created_at ? Date.parse(i.created_at) || 0 : 0);

function sameLocalDate(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** Today and Earlier (local calendar date), action alerts first, then newest first. Empty sections are left out. */
export function alertSections(items: NotificationItem[], now: Date): { key: AlertSectionKey; items: NotificationItem[] }[] {
  const order = (a: NotificationItem, b: NotificationItem) =>
    Number(isActionAlert(b.kind)) - Number(isActionAlert(a.kind)) || time(b) - time(a);
  const today = items.filter((i) => i.created_at && sameLocalDate(new Date(i.created_at), now)).sort(order);
  const earlier = items.filter((i) => !today.includes(i)).sort(order);
  return [
    { key: 'today' as const, items: today },
    { key: 'earlier' as const, items: earlier },
  ].filter((s) => s.items.length > 0);
}
