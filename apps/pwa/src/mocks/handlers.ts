import { http, HttpResponse } from 'msw';
import type { TicketStatus } from '@city-os/schemas';

const tickets = [
  {
    id: 1,
    ticket_uid: 'MOB-001',
    title: 'Pothole on Jalan Skudai',
    description: 'Large pothole near the shopping mall causing traffic hazard.',
    status: 'OPEN' as TicketStatus,
    lat: 1.4920,
    lng: 103.7410,
    location_desc: 'Jalan Skudai, Johor Bahru',
    assigned_to: 'me',
    department_id: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 2,
    ticket_uid: 'MOB-002',
    title: 'Streetlight outage at Taman University',
    description: 'Streetlights not working along Jalan Universiti for 3 days.',
    status: 'IN_PROGRESS' as TicketStatus,
    lat: 1.4940,
    lng: 103.7420,
    location_desc: 'Taman Universiti, Johor Bahru',
    assigned_to: 'me',
    department_id: 2,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 3,
    ticket_uid: 'MOB-003',
    title: 'Illegal dumping at Jalan Kebun Teh',
    description: 'Construction waste dumped on roadside.',
    status: 'ASSIGNED' as TicketStatus,
    lat: 1.4800,
    lng: 103.7350,
    location_desc: 'Jalan Kebun Teh, Johor Bahru',
    assigned_to: 'me',
    department_id: 3,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

let ticketStore = [...tickets];

const departments = [
  { id: 1, name: 'Jalan', name_en: 'Roads', code: 'JLN', is_active: true, kind: 'internal' },
  { id: 2, name: 'Elektrik', name_en: 'Electrical', code: 'ELK', is_active: true, kind: 'internal' },
  { id: 3, name: 'Kebersihan', name_en: 'Cleansing', code: 'KBR', is_active: true, kind: 'internal' },
];

export const handlers = [
  http.get('*/api/v1/events', () => {
    return HttpResponse.json(ticketStore);
  }),

  // Registered before `/events/:id` so the literal paths win.
  http.post('*/api/v1/events/dedup-check', () =>
    HttpResponse.json({ is_duplicate: false, matched_ticket_uid: null, matches: [], radius_m: 100, window_minutes: 1440 }),
  ),

  http.get('*/api/v1/departments', () => HttpResponse.json(departments)),

  // City Help has not shipped this yet (tapway/city-help-2.0#416), so the picker stays hidden.
  http.get('*/api/v1/cameras/options', () => HttpResponse.json({ detail: 'Not Found' }, { status: 404 })),

  http.get('*/api/v1/events/:id/snapshot', ({ params }) =>
    HttpResponse.json({
      event_id: Number(params.id),
      // 1×1 grey JPEG
      snapshot:
        'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAAaADAAQAAAABAAAAAQAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgAAQABAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMAAgICAgICAwICAwUDAwMFBgUFBQUGCAYGBgYGCAoICAgICAgKCgoKCgoKCgwMDAwMDA4ODg4ODw8PDw8PDw8PD//bAEMBAgICBAQEBwQEBxALCQsQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEP/dAAQAAf/aAAwDAQACEQMRAD8AKKKKAP/Z',
    }),
  ),

  http.post('*/api/v1/events/:uid/review', async ({ params, request }) => {
    const body = (await request.json()) as { decision: 'approve' | 'reject' };
    return HttpResponse.json({
      ticket_uid: params.uid,
      status: body.decision === 'approve' ? 'CLOSED' : 'IN_PROGRESS',
      workflow_state: body.decision === 'approve' ? 'closed' : 'handling',
      decision: body.decision,
      event_id: null,
    });
  }),

  http.post('*/api/v1/events/:uid/actions/assign_department', async ({ params, request }) => {
    const body = (await request.json()) as { fields: { department_id: number } };
    const ticket = ticketStore.find((t) => t.ticket_uid === params.uid);
    if (!ticket) return new HttpResponse(null, { status: 404 });
    ticket.department_id = body.fields.department_id;
    ticket.status = 'ASSIGNED' as TicketStatus;
    return HttpResponse.json(ticket);
  }),

  http.post('*/api/v1/supervisions', async ({ request }) => {
    const body = (await request.json()) as { ticket_uid: string; comments?: string };
    const ticket = ticketStore.find((t) => t.ticket_uid === body.ticket_uid);
    return HttpResponse.json(
      {
        id: Date.now(),
        ticket_id: ticket?.id ?? 0,
        ticket_uid: body.ticket_uid,
        comments: body.comments ?? null,
        status: 'pending',
        created_at: new Date().toISOString(),
      },
      { status: 201 },
    );
  }),

  http.get('*/api/v1/events/:id', ({ params }) => {
    const ticket = ticketStore.find((t) => t.id === Number(params.id));
    if (!ticket) return new HttpResponse(null, { status: 404 });
    return HttpResponse.json(ticket);
  }),

  http.patch('*/api/v1/events/:id/transition', async ({ params, request }) => {
    const ticket = ticketStore.find((t) => t.id === Number(params.id));
    if (!ticket) return new HttpResponse(null, { status: 404 });
    const body = (await request.json()) as any;
    ticket.status = body.status || ticket.status;
    return HttpResponse.json(ticket);
  }),
];
