import type { MessageKey } from '../i18n/en';
import type { TicketListItem } from './help-api';

export type TimeRange = 'all' | 'today' | 'backlog' | '7d' | '30d';

export const TIME_RANGES: { id: TimeRange; labelKey: MessageKey }[] = [
  { id: 'all', labelKey: 'range.all' },
  { id: 'today', labelKey: 'range.today' },
  { id: 'backlog', labelKey: 'range.backlog' },
  { id: '7d', labelKey: 'range.7d' },
  { id: '30d', labelKey: 'range.30d' },
];

const DAY = 86_400_000;
/** Kuala Lumpur is UTC+8 all year (no daylight saving), so a fixed offset is exact. */
const KL_OFFSET = 8 * 3_600_000;

/** 00:00 today in Kuala Lumpur, whatever the phone's own time zone. */
export function startOfDayKL(now: Date): Date {
  return new Date(Math.floor((now.getTime() + KL_OFFSET) / DAY) * DAY - KL_OFFSET);
}

/** City Help stores UTC; a time sent without a zone is read as UTC, not phone time. */
export function parseServerTime(value: string | null): number | null {
  if (!value) return null;
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(value);
  const ms = Date.parse(hasZone ? value : `${value}Z`);
  return Number.isNaN(ms) ? null : ms;
}

export const isOpen = (t: Pick<TicketListItem, 'status'>) => t.status !== 'RESOLVED' && t.status !== 'CLOSED';

/**
 * Whether a ticket falls in the time range. City Help has no date filter on the
 * list yet (tapway/city-help-2.0#398), so this filters the loaded page.
 * Backlog = still open and reported before today.
 */
export function inRange(t: TicketListItem, range: TimeRange, now: Date): boolean {
  if (range === 'all') return true;
  const made = parseServerTime(t.created_at);
  if (made === null) return false;
  const today = startOfDayKL(now).getTime();
  switch (range) {
    case 'today':
      return made >= today;
    case 'backlog':
      return isOpen(t) && made < today;
    case '7d':
      return made >= now.getTime() - 7 * DAY;
    case '30d':
      return made >= now.getTime() - 30 * DAY;
  }
}
