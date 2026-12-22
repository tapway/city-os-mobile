import { isOpen, parseServerTime } from './time-range';

/** How far a ticket is from its SLA deadline, for "Due in 2h 5m" or "Overdue 25m". Null when done or no deadline. */
export function slaInfo(
  deadline: string | null | undefined,
  status: string,
  now: Date,
): { late: boolean; span: string } | null {
  if (!isOpen({ status })) return null;
  const due = parseServerTime(deadline ?? null);
  if (due === null) return null;
  const minutes = Math.round((due - now.getTime()) / 60_000);
  const m = Math.abs(minutes);
  const span = m >= 1440 ? `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h` : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
  return { late: minutes < 0, span };
}
