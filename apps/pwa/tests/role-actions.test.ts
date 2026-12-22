import { describe, expect, it } from 'vitest';
import { mainActions } from '../src/lib/role-actions';
import type { TicketDetail } from '../src/lib/help-api';
import { en } from '../src/i18n/en';
import { ms } from '../src/i18n/ms';

const ticket = (over: Partial<TicketDetail>) =>
  ({ status: 'OPEN', workflow_state: 'confirmed', assigned_to: null, department_id: null, available_actions: [], ...over }) as TicketDetail;
const offered = (...names: string[]) => names.map((action) => ({ action }));
const ids = (role: Parameters<typeof mainActions>[0], t: TicketDetail) =>
  mainActions(role, t).map((a) => (a.kind === 'field' ? a.button.action : a.id));

describe('role-actions: one main action per role', () => {
  it('engineer: the field actions the server offers', () => {
    const t = ticket({ workflow_state: 'dispatch', available_actions: offered('accept', 'need_support') });
    expect(ids('engineer', t)).toEqual(['accept', 'need_support']);
  });

  it('dispatcher: Assign before a department has it, Reassign after', () => {
    expect(ids('dispatcher', ticket({ workflow_state: 'confirmed', available_actions: offered('assign_department') }))).toEqual(['assign']);
    for (const state of ['dispatch', 'accepted', 'in_progress', 'waiting_for_support']) {
      expect(ids('dispatcher', ticket({ workflow_state: state, department_id: 3, available_actions: offered('assign_department') }))).toEqual([
        'reassign',
      ]);
    }
  });

  it('dispatcher: nothing when the server does not offer assign_department', () => {
    expect(ids('dispatcher', ticket({ workflow_state: 'confirmed' }))).toEqual([]);
  });

  it('reviewer: Send Back and Approve when the server offers the review', () => {
    const t = ticket({ status: 'RESOLVED', workflow_state: 'review', available_actions: offered('review_approve', 'review_reject') });
    expect(ids('reviewer', t)).toEqual(['send_back', 'approve']);
    expect(ids('reviewer', ticket({ status: 'RESOLVED', workflow_state: 'review' }))).toEqual([]);
  });

  it('supervisor: Nudge on an open ticket someone holds', () => {
    expect(ids('supervisor', ticket({ status: 'IN_PROGRESS', assigned_to: 'aiman' }))).toEqual(['nudge']);
    expect(ids('supervisor', ticket({ status: 'ASSIGNED', department_id: 3 }))).toEqual(['nudge']);
    expect(ids('supervisor', ticket({ status: 'OPEN' }))).toEqual([]);
    expect(ids('supervisor', ticket({ status: 'CLOSED', assigned_to: 'aiman' }))).toEqual([]);
    expect(ids('supervisor', ticket({ status: 'RESOLVED', assigned_to: 'aiman' }))).toEqual([]);
  });

  it('mainActions_operatorOnIntakeTicket_offersVoidAndConfirm', () => {
    const t = ticket({ workflow_state: 'intake', available_actions: offered('confirm', 'void') });
    expect(ids('operator', t)).toEqual(['void', 'verify']);
    expect(mainActions('operator', t).find((a) => a.kind === 'role' && a.id === 'void')).toMatchObject({ danger: true });
  });

  it('mainActions_operatorWhenServerOffersNeither_offersNothing', () => {
    expect(ids('operator', ticket({ workflow_state: 'confirmed', available_actions: offered('assign_department', 'accept') }))).toEqual([]);
  });

  it('labels exist in English and Malay', () => {
    const all = [
      ...mainActions('dispatcher', ticket({ available_actions: offered('assign_department') })),
      ...mainActions('dispatcher', ticket({ workflow_state: 'dispatch', department_id: 3, available_actions: offered('assign_department') })),
      ...mainActions('reviewer', ticket({ available_actions: offered('review_approve', 'review_reject') })),
      ...mainActions('supervisor', ticket({ status: 'IN_PROGRESS', assigned_to: 'a' })),
      ...mainActions('operator', ticket({ workflow_state: 'intake', available_actions: offered('confirm', 'void') })),
    ];
    for (const a of all) {
      if (a.kind !== 'role') continue;
      expect(en[a.labelKey], a.labelKey).toBeTruthy();
      expect(ms[a.labelKey], a.labelKey).toBeTruthy();
    }
  });
});
