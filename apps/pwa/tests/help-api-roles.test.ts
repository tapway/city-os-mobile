import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assignDepartment,
  dedupCheck,
  getSnapshot,
  listCameraOptions,
  listDepartments,
  listTicketsQuery,
  nudgeTicket,
  reviewTicket,
} from '../src/lib/help-api';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('help-api: builds role requests', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const call = () => {
    const [url, init] = fetchMock.mock.calls[0]!;
    return { url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(init.body) : undefined };
  };

  it('adds stage and sort to the list query', () => {
    expect(listTicketsQuery({ stage: 'review', sort: 'sla' })).toBe('stage=review&sort=sla&limit=25&offset=0');
  });

  it('adds open, sla_stage and bbox to the list query', () => {
    expect(listTicketsQuery({ open: true, sla_stage: 'overdue', bbox: '101.6,3.1,101.7,3.2' })).toBe(
      'open=true&sla_stage=overdue&bbox=101.6%2C3.1%2C101.7%2C3.2&limit=25&offset=0',
    );
  });

  it('reviews a ticket with a decision and comments', async () => {
    fetchMock.mockResolvedValueOnce(json({ ticket_uid: 'CH-1', status: 'CLOSED', decision: 'approve' }));
    await reviewTicket('CH-1', 'approve', 'Looks fixed');
    expect(call()).toEqual({
      url: '/api/v1/events/CH-1/review',
      method: 'POST',
      body: { decision: 'approve', comments: 'Looks fixed' },
    });
  });

  it('nudges a ticket through a supervision', async () => {
    fetchMock.mockResolvedValueOnce(json({ id: 1, ticket_id: 1, status: 'pending' }));
    await nudgeTicket('CH-1', 'Please update');
    expect(call()).toEqual({
      url: '/api/v1/supervisions',
      method: 'POST',
      body: { ticket_uid: 'CH-1', comments: 'Please update' },
    });
  });

  it('assigns a ticket to a department', async () => {
    fetchMock.mockResolvedValueOnce(json({ ticket_uid: 'CH-1' }));
    await assignDepartment('CH-1', 4, 'Roads team');
    expect(call()).toEqual({
      url: '/api/v1/events/CH-1/actions/assign_department',
      method: 'POST',
      body: { comment: 'Roads team', fields: { department_id: 4 } },
    });
  });

  it('lists departments', async () => {
    fetchMock.mockResolvedValueOnce(
      json([{ id: 4, name: 'Jalan', name_en: 'Roads', code: 'JLN', is_active: true, kind: 'internal' }]),
    );
    const rows = await listDepartments();
    expect(call().url).toBe('/api/v1/departments');
    expect(rows[0]!.code).toBe('JLN');
  });

  it('gets a camera snapshot by ticket id', async () => {
    fetchMock.mockResolvedValueOnce(json({ event_id: 12, snapshot: 'data:image/jpeg;base64,AAA' }));
    const snap = await getSnapshot(12);
    expect(call().url).toBe('/api/v1/events/12/snapshot');
    expect(snap.snapshot).toMatch(/^data:image\/jpeg/);
  });

  it('checks for a duplicate report at a point', async () => {
    fetchMock.mockResolvedValueOnce(json({ is_duplicate: false, matches: [] }));
    await dedupCheck(3.1412, 101.6865, 'INF6');
    expect(call()).toEqual({
      url: '/api/v1/events/dedup-check',
      method: 'POST',
      body: { lat: 3.1412, lng: 101.6865, incident_type_code: 'INF6' },
    });
  });

  it('lists camera options', async () => {
    fetchMock.mockResolvedValueOnce(
      json([{ camera_code: 'C1', name: 'Jalan Ampang', area_code: null, lat: 3.1, lng: 101.7, online_status: 'online' }]),
    );
    const cams = await listCameraOptions();
    expect(call().url).toBe('/api/v1/cameras/options');
    expect(cams?.[0]?.camera_code).toBe('C1');
  });

  it('gives null for camera options when the server has no such route', async () => {
    fetchMock.mockResolvedValueOnce(json({ detail: 'Not Found' }, 404));
    await expect(listCameraOptions()).resolves.toBeNull();
  });
});
