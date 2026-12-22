import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VerifyRow, canVerifySwipe } from '../src/routes/verify-row';
import type { TicketListItem } from '../src/lib/help-api';

const ticket = (over: Partial<TicketListItem> = {}): TicketListItem => ({
  id: 1, ticket_uid: 'CH-1', title: 'Illegal parking', status: 'OPEN', lane: null, source: 'ai',
  department_id: null, incident_type_id: null, lat: null, lng: null, location_desc: null,
  created_at: null, updated_at: null, assigned_to: null, sla_deadline: null, sla_breached: false,
  workflow_state: 'intake', image_urls: ['detections/1.jpg'], ...over,
} as TicketListItem);

const render = (tk: TicketListItem, online = true) =>
  renderToStaticMarkup(createElement(VerifyRow, { ticket: tk, role: 'operator', online, now: new Date(2026, 11, 22), onOpen: () => {}, onSwipe: () => {} }));

describe('VerifyRow', () => {
  it('verifyRow_showsDetectionImage_whenImageUrls', () => {
    const html = render(ticket());
    expect(html).toContain('src="/detections/1.jpg"');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('alt="What the camera detected"');
  });

  it('verifyRow_noImage_whenEmpty', () => {
    expect(render(ticket({ image_urls: [] }))).not.toContain('<img');
    expect(render(ticket({ image_urls: null }))).not.toContain('<img');
  });

  it('verifyRow_swipeOnlyWhenOnline', () => {
    expect(render(ticket(), true)).not.toContain('data-disabled="true"');
    expect(render(ticket(), false)).toContain('data-disabled="true"');
  });
});

describe('VerifyRow keeps the normal row', () => {
  it('verifyRow_showsStatusSlaAssigneeAndNumber_likeOtherRows', () => {
    const html = render(ticket({ status: 'OPEN', assigned_to: 'Ali', sla_deadline: new Date(2026, 11, 23).toISOString() }));
    expect(html).toContain('chip-status');
    expect(html).toContain('Ali');
    expect(html).toContain('CH-1');
    expect(html).toMatch(/Due in|Overdue/);
  });
});

describe('canVerifySwipe', () => {
  it('canVerifySwipe_operatorOnVerifyStage_true', () => {
    expect(canVerifySwipe('operator', ticket())).toBe(true);
    expect(canVerifySwipe('operator', ticket({ source: 'AI' }))).toBe(true);
  });

  it('canVerifySwipe_otherRoleOrStage_false', () => {
    expect(canVerifySwipe('supervisor', ticket())).toBe(false);
    expect(canVerifySwipe('operator', ticket({ workflow_state: 'confirmed' }))).toBe(false);
    expect(canVerifySwipe('operator', ticket({ workflow_state: undefined }))).toBe(false);
    expect(canVerifySwipe('operator', ticket({ source: 'PHONE' }))).toBe(false);
  });
});
