/**
 * Per-officer alert read state, kept on the phone.
 *
 * City Help keeps one read_at per notification row, and a team or role row is
 * shared, so a colleague's read would clear your alert. The phone keeps its own
 * set of read ids per username instead, and ignores read_at for the badge.
 */
import { isActionAlert } from './alert-kinds';
import type { NotificationItem } from './notifications-api';

const MAX_IDS = 500;

type User = string | null | undefined;

const key = (user: string) => `cityos.alerts.read.${user.toLowerCase()}`;

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function load(user: User, storage: Storage | null): number[] {
  if (!user || !storage) return [];
  try {
    const parsed: unknown = JSON.parse(storage.getItem(key(user)) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

function save(user: User, ids: number[], storage: Storage | null): void {
  if (!user || !storage) return;
  try {
    storage.setItem(key(user), JSON.stringify(ids.slice(-MAX_IDS)));
  } catch {
    // Storage full or blocked: read state lasts until reload, nothing breaks.
  }
}

export function isRead(user: User, item: NotificationItem, storage = defaultStorage()): boolean {
  return load(user, storage).includes(item.id);
}

export function markRead(user: User, ids: number[], storage = defaultStorage()): void {
  const drop = new Set(ids);
  save(user, [...load(user, storage).filter((id) => !drop.has(id)), ...ids], storage);
}

export function markUnread(user: User, ids: number[], storage = defaultStorage()): void {
  const drop = new Set(ids);
  save(user, load(user, storage).filter((id) => !drop.has(id)), storage);
}

export function markTicketRead(user: User, items: NotificationItem[], ticketUid: string, storage = defaultStorage()): void {
  markRead(user, items.filter((i) => i.ticket_uid === ticketUid).map((i) => i.id), storage);
}

/** The badge: action alerts this officer has not read on this phone. */
export function unreadActionCount(user: User, items: NotificationItem[], storage = defaultStorage()): number {
  const read = new Set(load(user, storage));
  return items.filter((i) => isActionAlert(i.kind) && !read.has(i.id)).length;
}
