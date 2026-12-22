import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VerifyRow, canVerifySwipe } from '../src/routes/verify-row';
import type { TicketListItem } from '../src/lib/help-api';

const ticket = (over: Partial<TicketListItem> = {}): TicketListItem => ({
  id: 1, ticket_uid: 'CH-1', title: 'Illegal parking', status: 'OPEN', lane: null, source: 'ai',
  department_id: null, incident_type_id: null, lat: null, lng: null, location_desc: null,
  created_at: null, updated_at: null, assigned_to: null, sla_deadline: null, sla_breached: false,
  work_stage: 'verify', image_urls: ['detections/1.jpg'], ...over,
} as TicketListItem);

const render = (tk: TicketListItem, online = true) =>
  renderToStaticMarkup(createElement(VerifyRow, { ticket: tk, online, onOpen: () => {}, onSwipe: () => {} }));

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

describe('canVerifySwipe', () => {
  it('canVerifySwipe_operatorOnVerifyStage_true', () => {
    expect(canVerifySwipe('operator', ticket())).toBe(true);
  });

  it('canVerifySwipe_otherRoleOrStage_false', () => {
    expect(canVerifySwipe('supervisor', ticket())).toBe(false);
    expect(canVerifySwipe('operator', ticket({ work_stage: 'intake' }))).toBe(false);
    expect(canVerifySwipe('operator', ticket({ work_stage: undefined }))).toBe(false);
  });
});
