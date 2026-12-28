import { describe, expect, it } from 'vitest';
import { INBOXES, inboxQuery, inboxRoles, workInboxes } from '../src/lib/work-inbox';
import { en } from '../src/i18n/en';
import { ms } from '../src/i18n/ms';

describe('work-inbox: orders roles and builds each chip\'s query', () => {
  it('orders roles engineer, dispatcher, reviewer, supervisor, operator', () => {
    expect(inboxRoles(['reviewer', 'dispatch_officer'])).toEqual(['dispatcher', 'reviewer']);
    expect(inboxRoles(['intake_officer', 'management', 'reviewer', 'dispatch_officer', 'handling_staff'])).toEqual([
      'engineer',
      'dispatcher',
      'reviewer',
      'supervisor',
      'operator',
    ]);
  });

  it('ignores roles that have no inbox', () => {
    expect(inboxRoles(['offline_access', 'handling_staff'])).toEqual(['engineer']);
    expect(inboxRoles(['offline_access'])).toEqual([]);
    expect(inboxRoles(undefined)).toEqual([]);
  });

  it('engineer: New is the department queue, the rest are own tickets', () => {
    expect(inboxQuery('engineer', 'new')).toEqual({ state: 'dispatch' });
    expect(inboxQuery('engineer', 'in_progress')).toEqual({
      status: ['ASSIGNED', 'VERIFIED', 'IN_PROGRESS'],
      assignee: 'me',
    });
    expect(inboxQuery('engineer', 'done')).toEqual({ status: ['RESOLVED', 'CLOSED'], assignee: 'me' });
  });

  it('operator: intake queue and closed', () => {
    expect(inboxQuery('operator', 'open')).toEqual({ stage: 'intake' });
    expect(inboxQuery('operator', 'closed')).toEqual({ status: ['CLOSED'] });
  });

  it('dispatcher: to assign and assigned', () => {
    expect(inboxQuery('dispatcher', 'to_assign')).toEqual({ stage: 'dispatch' });
    expect(inboxQuery('dispatcher', 'assigned')).toEqual({ stage: 'handling' });
  });

  it('reviewer: to review and closed', () => {
    expect(inboxQuery('reviewer', 'to_review')).toEqual({ stage: 'review' });
    expect(inboxQuery('reviewer', 'closed')).toEqual({ status: ['CLOSED'] });
  });

  it('supervisor: server SLA filters, nearest deadline first', () => {
    expect(inboxQuery('supervisor', 'overdue')).toEqual({ open: true, sla_stage: 'breached', sort: 'sla' });
    expect(inboxQuery('supervisor', 'due_soon')).toEqual({ open: true, sla_stage: 'near', sort: 'sla' });
    expect(inboxQuery('supervisor', 'all_open')).toEqual({ open: true });
  });

  it('an unknown chip falls back to the inbox\'s first chip', () => {
    expect(inboxQuery('dispatcher', 'nope')).toEqual({ stage: 'dispatch' });
  });

  it('every label exists in English and Malay', () => {
    for (const inbox of Object.values(INBOXES)) {
      for (const key of [inbox.titleKey, inbox.labelKey, ...inbox.chips.map((c) => c.labelKey)]) {
        expect(en[key], key).toBeTruthy();
        expect(ms[key], key).toBeTruthy();
      }
    }
  });
});

describe('workInboxes: the same inbox choice for the Work tab and the ticket screen (#51)', () => {
  it('gives Operator to an account that may take in tickets but holds no inbox role', () => {
    expect(workInboxes(['help:tickets:read', 'help:tickets:write'])).toEqual(['operator']);
  });
  it('gives Supervisor to an account with neither an inbox role nor intake', () => {
    expect(workInboxes(['help:tickets:read'])).toEqual(['supervisor']);
    expect(workInboxes(undefined)).toEqual(['supervisor']);
  });
  it('keeps the role inboxes when the account holds any', () => {
    expect(workInboxes(['handling_staff', 'help:tickets:write'])).toEqual(['engineer']);
  });
});
