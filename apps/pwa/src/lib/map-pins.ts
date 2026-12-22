import type { ListTicketsParams, TicketListItem } from './help-api';
import { INBOXES, type InboxRole } from './work-inbox';
import { slaInfo } from './sla-text';

export type PinTone = 'new' | 'progress' | 'done' | 'bad';

export interface Pin {
  ticket: TicketListItem;
  lat: number;
  lng: number;
  tone: PinTone;
}

/** Kuala Lumpur city centre, for when there is nothing to fit the map to. */
export const KL_CENTRE: [number, number] = [101.6869, 3.139];

/**
 * Which tickets the Map tab shows for an inbox: engineers their own open work,
 * reviewers work waiting for review, everyone else all open tickets.
 */
export function mapParams(role: InboxRole): ListTicketsParams {
  if (role === 'engineer') return INBOXES.engineer.chips.find((c) => c.id === 'in_progress')!.params;
  if (role === 'reviewer') return INBOXES.reviewer.chips.find((c) => c.id === 'to_review')!.params;
  return { open: true };
}

export function pinTone(t: Pick<TicketListItem, 'status' | 'sla_deadline'>, now: Date): PinTone {
  if (slaInfo(t.sla_deadline, t.status, now)?.late) return 'bad';
  if (t.status === 'IN_PROGRESS') return 'progress';
  if (t.status === 'RESOLVED' || t.status === 'CLOSED') return 'done';
  return 'new';
}

const valid = (lat: number | null, lng: number | null): boolean =>
  lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

/** Tickets with usable coordinates, as pins. */
export function toPins(tickets: TicketListItem[], now: Date): Pin[] {
  return tickets.filter((t) => valid(t.lat, t.lng)).map((t) => ({ ticket: t, lat: t.lat!, lng: t.lng!, tone: pinTone(t, now) }));
}

/** Opens the phone's maps app at the point (Android handles geo: links). */
export function directionsHref(lat: number, lng: number): string {
  return `geo:${lat},${lng}?q=${lat},${lng}`;
}

const ROLE_KEY = 'cityos.work.role';

/** The inbox last open on the Work tab, so the Map shows the same one. */
export function rememberWorkRole(role: InboxRole): void {
  try {
    sessionStorage.setItem(ROLE_KEY, role);
  } catch {
    // storage blocked: the Map falls back to the first inbox
  }
}

export function lastWorkRole(allowed: readonly InboxRole[]): InboxRole | undefined {
  try {
    const r = sessionStorage.getItem(ROLE_KEY) as InboxRole | null;
    return r && allowed.includes(r) ? r : undefined;
  } catch {
    return undefined;
  }
}
