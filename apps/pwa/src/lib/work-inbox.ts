import type { MessageKey } from '../i18n/en';
import type { ListTicketsParams } from './help-api';
import { canCreateTickets } from './permissions';

/** One inbox per City Help role the phone serves. */
export type InboxRole = 'engineer' | 'dispatcher' | 'reviewer' | 'supervisor' | 'operator';

export interface InboxChip {
  id: string;
  labelKey: MessageKey;
  params: ListTicketsParams;
}

export interface Inbox {
  /** The City Help role that opens this inbox. */
  role: string;
  /** Work screen title. */
  titleKey: MessageKey;
  /** Name in the role switch. */
  labelKey: MessageKey;
  chips: InboxChip[];
}

/** Fixed order: the role switch lists inboxes this way and opens on the first. */
const ORDER: InboxRole[] = ['engineer', 'dispatcher', 'reviewer', 'supervisor', 'operator'];

export const INBOXES: Record<InboxRole, Inbox> = {
  engineer: {
    role: 'handling_staff',
    titleKey: 'inbox.engineer.title',
    labelKey: 'inbox.engineer.label',
    chips: [
      // New is the department's dispatch queue (scoped by City Help), so no assignee filter.
      { id: 'new', labelKey: 'tickets.filter.new', params: { state: 'dispatch' } },
      {
        id: 'in_progress',
        labelKey: 'tickets.filter.inProgress',
        params: { status: ['ASSIGNED', 'VERIFIED', 'IN_PROGRESS'], assignee: 'me' },
      },
      { id: 'done', labelKey: 'tickets.filter.done', params: { status: ['RESOLVED', 'CLOSED'], assignee: 'me' } },
    ],
  },
  dispatcher: {
    role: 'dispatch_officer',
    titleKey: 'inbox.dispatcher.title',
    labelKey: 'inbox.dispatcher.label',
    chips: [
      { id: 'to_assign', labelKey: 'inbox.dispatcher.title', params: { stage: 'dispatch' } },
      { id: 'assigned', labelKey: 'inbox.chip.assigned', params: { stage: 'handling' } },
    ],
  },
  reviewer: {
    role: 'reviewer',
    titleKey: 'inbox.reviewer.title',
    labelKey: 'inbox.reviewer.label',
    chips: [
      { id: 'to_review', labelKey: 'inbox.reviewer.title', params: { stage: 'review' } },
      { id: 'closed', labelKey: 'inbox.chip.closed', params: { status: ['CLOSED'] } },
    ],
  },
  supervisor: {
    role: 'management',
    titleKey: 'inbox.supervisor.title',
    labelKey: 'inbox.supervisor.label',
    chips: [
      { id: 'overdue', labelKey: 'inbox.supervisor.title', params: { open: true, sla_stage: 'breached', sort: 'sla' } },
      { id: 'due_soon', labelKey: 'inbox.chip.dueSoon', params: { open: true, sla_stage: 'near', sort: 'sla' } },
      { id: 'all_open', labelKey: 'inbox.chip.allOpen', params: { open: true } },
    ],
  },
  operator: {
    role: 'intake_officer',
    titleKey: 'inbox.operator.title',
    labelKey: 'inbox.operator.label',
    // City Help has no "created by me" filter, so Operators see the intake queue.
    chips: [
      { id: 'open', labelKey: 'inbox.chip.open', params: { stage: 'intake' } },
      { id: 'closed', labelKey: 'inbox.chip.closed', params: { status: ['CLOSED'] } },
    ],
  },
};

/** The inboxes a user can open, in the fixed order. Roles without an inbox are ignored. */
export function inboxRoles(roles: readonly string[] | undefined): InboxRole[] {
  return ORDER.filter((r) => roles?.includes(INBOXES[r].role));
}

/**
 * The inboxes the Work tab and the ticket screen use. Without any of the five roles, an account that
 * may take in tickets gets Operator, others get Supervisor; the server decides what they may read.
 */
export function workInboxes(roles: readonly string[] | undefined): InboxRole[] {
  const found = inboxRoles(roles);
  return found.length ? found : [canCreateTickets(roles) ? 'operator' : 'supervisor'];
}

/** List parameters for a chip; an unknown chip id falls back to the inbox's first chip. */
export function inboxQuery(role: InboxRole, chipId: string): ListTicketsParams {
  const { chips } = INBOXES[role];
  return (chips.find((c) => c.id === chipId) ?? chips[0]!).params;
}
