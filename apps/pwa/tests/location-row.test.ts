// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from 'konsta/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const getPlace = vi.fn();
vi.mock('../src/lib/help-api', () => ({ getPlace: (uid: string) => getPlace(uid) }));
const { LocationRow } = await import('../src/routes/location-row');

const RAW = 'Camera: 0123456789abcdef0123456789abcdef';
let host: HTMLDivElement;
let root: Root;
async function show(ticket: { location_desc: string | null; camera_name?: string | null }) {
  const client = new QueryClient();
  const row = createElement(LocationRow, { ticket: { ticket_uid: 'CH-1', ...ticket }, lat: 3.071491, lng: 101.692659 });
  await act(async () => {
    root.render(createElement(QueryClientProvider, { client }, createElement(App, { theme: 'material' } as never, row)));
  });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return host.textContent!;
}

beforeEach(() => {
  getPlace.mockReset();
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('LocationRow', () => {
  it('uses the text from City Help when it is readable, without another request', async () => {
    expect(await show({ location_desc: 'Jalan Kepong Lama', camera_name: 'C7551F' })).toContain('C7551F · Jalan Kepong Lama');
    expect(getPlace).not.toHaveBeenCalled();
  });

  it('looks up the camera and road when the location is only a camera ID', async () => {
    getPlace.mockResolvedValue({ camera: 'C026', road: 'Jalan Gombak', near: false });
    const text = await show({ location_desc: RAW });
    expect(getPlace).toHaveBeenCalledWith('CH-1');
    expect(text).toContain('C026 · Jalan Gombak');
    expect(text).not.toContain('101.69');
    expect(host.querySelector('a')!.getAttribute('href')).toBe('https://maps.google.com/?q=3.071491,101.692659');
  });

  it('says Near when the road comes from the closest camera', async () => {
    getPlace.mockResolvedValue({ camera: 'ROL44', road: 'Jalan Raja', near: true });
    expect(await show({ location_desc: RAW })).toContain('ROL44 · Near Jalan Raja');
  });

  it.each([['the lookup fails', () => Promise.reject(new Error('502'))], ['nothing is known', () => Promise.resolve({ camera: null, road: null, near: false })]])(
    'shows coordinates when %s',
    async (_name, answer) => {
      getPlace.mockImplementation(answer);
      expect(await show({ location_desc: null })).toContain('3.0715');
    },
  );
});
