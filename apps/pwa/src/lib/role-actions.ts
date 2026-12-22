/**
 * The main actions on the ticket screen, by the inbox the user opened it from.
 *
 * Like the field actions, the PWA does not decide what is allowed: dispatch and
 * review buttons appear only when City Help lists the matching action in
 * `available_actions`. Nudge is a supervision request, which City Help does not
 * list there, so it shows on any open ticket a person or department holds.
 */
import type { MessageKey } from '../i18n/en';
import type { TicketDetail } from './help-api';
import { actionButtons, offeredNames, type ActionButton } from './ticket-actions';
import { isOpen } from './time-range';
import type { InboxRole } from './work-inbox';

export type RoleActionId = 'assign' | 'reassign' | 'send_back' | 'approve' | 'nudge' | 'void' | 'verify';

export type RoleAction =
  | { kind: 'field'; button: ActionButton }
  | { kind: 'role'; id: RoleActionId; labelKey: MessageKey; testId: string; danger?: boolean };

const role = (id: RoleActionId, labelKey: MessageKey, danger?: boolean): RoleAction => ({
  kind: 'role',
  id,
  labelKey,
  testId: `ticket-action-${id.replace(/_/g, '-')}`,
  ...(danger ? { danger } : {}),
});

/** Waiting to be handed to a department (City Help DEPARTMENT_SCOPED_STATES minus `dispatch`, which already has one). */
const UNASSIGNED_STATES = new Set(['intake', 'confirmed']);

export function mainActions(inbox: InboxRole, t: TicketDetail): RoleAction[] {
  const offered = offeredNames(t.available_actions);
  switch (inbox) {
    case 'engineer':
      return actionButtons(t.available_actions).map((button) => ({ kind: 'field', button }));
    case 'dispatcher':
      if (!offered.has('assign_department')) return [];
      return UNASSIGNED_STATES.has(t.workflow_state ?? '') && t.department_id == null
        ? [role('assign', 'role.assign')]
        : [role('reassign', 'role.reassign')];
    case 'reviewer': {
      const out: RoleAction[] = [];
      if (offered.has('review_reject')) out.push(role('send_back', 'role.sendBack', true));
      if (offered.has('review_approve')) out.push(role('approve', 'role.approve'));
      return out;
    }
    case 'supervisor':
      return isOpen(t) && (t.assigned_to || t.department_id != null) ? [role('nudge', 'role.nudge')] : [];
    case 'operator': {
      // The same verdict as the swipe on the Work row, for Operators who can't or won't swipe.
      const out: RoleAction[] = [];
      if (offered.has('void')) out.push(role('void', 'role.void', true));
      if (offered.has('confirm')) out.push(role('verify', 'role.confirm'));
      return out;
    }
  }
}
