import type { MessageKey } from '../i18n/en';
import type { ListTicketsParams } from './help-api';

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
  /** The City Help permission that opens it too, whatever the city calls the role (#41). */
  permission: string;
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
    permission: 'help:tickets:handle',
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
    permission: 'help:tickets:dispatch',
    titleKey: 'inbox.dispatcher.title',
    labelKey: 'inbox.dispatcher.label',
    chips: [
      { id: 'to_assign', labelKey: 'inbox.dispatcher.title', params: { stage: 'dispatch' } },
      { id: 'assigned', labelKey: 'inbox.chip.assigned', params: { stage: 'handling' } },
    ],
  },
  reviewer: {
    role: 'reviewer',
    permission: 'help:tickets:review',
    titleKey: 'inbox.reviewer.title',
    labelKey: 'inbox.reviewer.label',
    chips: [
      { id: 'to_review', labelKey: 'inbox.reviewer.title', params: { stage: 'review' } },
      { id: 'closed', labelKey: 'inbox.chip.closed', params: { status: ['CLOSED'] } },
    ],
  },
  supervisor: {
    role: 'management',
    permission: 'help:supervision:manage',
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
    permission: 'help:tickets:intake',
    titleKey: 'inbox.operator.title',
    labelKey: 'inbox.operator.label',
    // City Help has no "created by me" filter, so Operators see the intake queue.
    chips: [
      { id: 'open', labelKey: 'inbox.chip.open', params: { stage: 'intake' } },
      { id: 'closed', labelKey: 'inbox.chip.closed', params: { status: ['CLOSED'] } },
    ],
  },
};

/** The inboxes a user can open, by role name or permission, in the fixed order. */
export function inboxRoles(roles: readonly string[] | undefined): InboxRole[] {
  return ORDER.filter((r) => roles?.includes(INBOXES[r].role) || roles?.includes(INBOXES[r].permission));
}

/** List parameters for a chip; an unknown chip id falls back to the inbox's first chip. */
export function inboxQuery(role: InboxRole, chipId: string): ListTicketsParams {
  const { chips } = INBOXES[role];
  return (chips.find((c) => c.id === chipId) ?? chips[0]!).params;
}
