import { describe, expect, it } from 'vitest';
import { INBOXES, inboxQuery, inboxRoles } from '../src/lib/work-inbox';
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
  it('a city role with only permissions gets the inboxes those permissions allow (#41)', () => {
    expect(inboxRoles(['jbiocc_supervisor', 'help:tickets:dispatch', 'help:tickets:intake', 'help:tickets:review']))
      .toEqual(['dispatcher', 'reviewer', 'operator']);
    expect(inboxRoles(['help:tickets:handle'])).toEqual(['engineer']);
    expect(inboxRoles(['help:supervision:manage'])).toEqual(['supervisor']);
  });
});
