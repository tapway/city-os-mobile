/**
 * What every Work row shows, in three fixed lines so all rows are the same
 * height: the title, the place (the line stays even when there is none), and
 * status, due time and ticket number on one line that never wraps.
 */
import type { ReactNode } from 'react';
import { BadgeCheck, CheckCircle2, CircleDot, Clock, Loader, MapPin } from 'lucide-react';
import type { TicketListItem } from '../lib/help-api';
import { placeLabel } from '../lib/ticket-text';
import { slaInfo } from '../lib/sla-text';
import type { Lang, t as translate } from '../i18n';
import { statusLabel } from '../i18n/labels';

const STATUS_STYLE: Record<string, [string, typeof CircleDot]> = {
  OPEN: ['st-new', CircleDot],
  VERIFIED: ['st-new', CircleDot],
  ASSIGNED: ['st-new', CheckCircle2],
  IN_PROGRESS: ['st-progress', Loader],
  RESOLVED: ['st-done', CheckCircle2],
  CLOSED: ['st-done', BadgeCheck],
};

export function ticketRowParts(
  { ticket, now, t, lang }: { ticket: TicketListItem; now: Date; t: typeof translate; lang: Lang },
): { title: ReactNode; subtitle: ReactNode; text: ReactNode; innerClassName: string } {
  const [statusClass, StatusIcon] = STATUS_STYLE[ticket.status] ?? ['st-new', CircleDot];
  const sla = slaInfo(ticket.sla_deadline, ticket.status, now);
  const place = placeLabel(ticket.location_desc);
  return {
    // Lets the row's text shrink to the screen, so long text ends in … instead of widening the row.
    innerClassName: 'ticket-row-inner',
    title: <span className="block truncate text-left text-[17px] font-medium leading-snug">{ticket.title}</span>,
    subtitle: (
      <span className="flex min-h-5 w-full items-center gap-1 text-left ink-muted">
        {place && (
          <>
            <MapPin size={14} aria-hidden="true" className="shrink-0" />
            <span className="min-w-0 truncate">{place}</span>
          </>
        )}
      </span>
    ),
    text: (
      <span className="mt-2 flex w-full flex-nowrap items-center gap-3 whitespace-nowrap">
        <span className={`chip-status shrink-0 ${statusClass}`}>
          <StatusIcon size={14} aria-hidden="true" />
          {statusLabel(ticket.status, lang)}
        </span>
        {sla && (
          <span className={`inline-flex min-w-0 items-center gap-1 text-sm ${sla.late ? 'ink-bad font-medium' : 'ink-muted'}`}>
            <Clock size={14} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{t(sla.late ? 'sla.overdue' : 'sla.dueIn', { span: sla.span })}</span>
          </span>
        )}
        <span className="num ml-auto shrink-0 text-sm ink-muted">{ticket.ticket_uid}</span>
      </span>
    ),
  };
}
