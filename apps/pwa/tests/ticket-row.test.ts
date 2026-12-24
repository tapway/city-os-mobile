import { describe, expect, it } from 'vitest';
import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ticketRowParts } from '../src/routes/ticket-row';
import { t } from '../src/i18n';
import type { TicketListItem } from '../src/lib/help-api';

const ticket = (over: Partial<TicketListItem> = {}): TicketListItem => ({
  id: 1, ticket_uid: 'CH-2026-01663', title: 'AI Detection: Pothole Detection', status: 'OPEN', lane: null, source: 'AI',
  department_id: null, incident_type_id: null, lat: null, lng: null, location_desc: 'Camera: TF_909_132 JALAN PUCHONG',
  created_at: null, updated_at: null, assigned_to: 'Ali', sla_deadline: new Date(2026, 11, 23).toISOString(), sla_breached: false,
  ...over,
} as TicketListItem);

const render = (tk: TicketListItem) => {
  const p = ticketRowParts({ ticket: tk, now: new Date(2026, 11, 22), t, lang: 'en' });
  return {
    title: renderToStaticMarkup(createElement(Fragment, null, p.title)),
    subtitle: renderToStaticMarkup(createElement(Fragment, null, p.subtitle)),
    text: renderToStaticMarkup(createElement(Fragment, null, p.text)),
  };
};

describe('Work ticket row: same height for every ticket', () => {
  it('ticketRow_title_isOneLineWithEllipsis', () => {
    expect(render(ticket()).title).toMatch(/class="[^"]*\btruncate\b/);
  });

  it('ticketRow_place_leftAlignedOneLine', () => {
    const { subtitle } = render(ticket());
    expect(subtitle).toContain('TF_909_132 JALAN PUCHONG');
    expect(subtitle).toMatch(/text-left/);
    expect(subtitle).toMatch(/\btruncate\b/);
  });

  it('ticketRow_noPlace_stillTakesTheLine', () => {
    const { subtitle } = render(ticket({ location_desc: 'Camera: e1680aa0b1c2d3e4f5a6b7c8d9e0f1a2' }));
    expect(subtitle).toMatch(/min-h-5/);
    expect(subtitle).not.toContain('e1680');
  });

  it('ticketRow_statusDueNumber_oneLineNumberOnRight', () => {
    const { text } = render(ticket());
    expect(text).toContain('chip-status');
    expect(text).toMatch(/Due in|Overdue/);
    expect(text).toMatch(/flex-nowrap/);
    expect(text).not.toMatch(/flex-wrap(?!-)/);
    expect(text).toMatch(/ml-auto[^"]*"[^>]*>CH-2026-01663</);
  });

  it('ticketRow_noAssignee_onTheRow', () => {
    const { text } = render(ticket({ assigned_to: 'Ali' }));
    expect(text).not.toContain('Ali');
    expect(render(ticket({ assigned_to: null })).text).not.toContain('Not Assigned');
  });
});
