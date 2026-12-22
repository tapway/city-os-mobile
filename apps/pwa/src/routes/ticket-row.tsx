/**
 * What every Work row shows: title, place, status, SLA, assignee and ticket
 * number. Shared by the plain row and the Operator's verify row so both look
 * the same.
 */
import type { ReactNode } from 'react';
import { BadgeCheck, CheckCircle2, CircleDot, Clock, Loader, MapPin } from 'lucide-react';
import type { TicketListItem } from '../lib/help-api';
import type { InboxRole } from '../lib/work-inbox';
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
  { ticket, role, now, t, lang }: { ticket: TicketListItem; role: InboxRole; now: Date; t: typeof translate; lang: Lang },
): { title: ReactNode; subtitle: ReactNode; text: ReactNode } {
  const [statusClass, StatusIcon] = STATUS_STYLE[ticket.status] ?? ['st-new', CircleDot];
  const sla = slaInfo(ticket.sla_deadline, ticket.status, now);
  const place = placeLabel(ticket.location_desc);
  return {
    title: <span className="line-clamp-2 whitespace-normal text-[17px] font-medium leading-snug">{ticket.title}</span>,
    subtitle: place ? (
      <span className="inline-flex items-center gap-1 whitespace-normal ink-muted">
        <MapPin size={14} aria-hidden="true" />
        {place}
      </span>
    ) : undefined,
    text: (
      <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={`chip-status ${statusClass}`}>
          <StatusIcon size={14} aria-hidden="true" />
          {statusLabel(ticket.status, lang)}
        </span>
        {sla && (
          <span className={`inline-flex items-center gap-1 text-sm ${sla.late ? 'ink-bad font-medium' : 'ink-muted'}`}>
            <Clock size={14} aria-hidden="true" />
            {t(sla.late ? 'sla.overdue' : 'sla.dueIn', { span: sla.span })}
          </span>
        )}
        {role !== 'engineer' && (
          <span className="text-sm ink-muted">{ticket.assigned_to ?? t('work.notAssigned')}</span>
        )}
        <span className="num ml-auto text-sm ink-muted">{ticket.ticket_uid}</span>
      </span>
    ),
  };
}
