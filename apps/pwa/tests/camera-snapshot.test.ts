import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

const getSnapshot = vi.fn();
vi.mock('../src/lib/help-api', () => ({ getSnapshot: (id: number) => getSnapshot(id) }));

const { CameraSnapshotView, snapshotQuery, SNAPSHOT_STALE_MS } = await import('../src/routes/camera-snapshot');

const render = (p: Partial<Parameters<typeof CameraSnapshotView>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(CameraSnapshotView, {
      src: 'data:image/jpeg;base64,AAA',
      failed: false,
      busy: false,
      takenAt: '2026-12-22T08:30:00Z',
      onRefresh: () => {},
      ...p,
    }),
  );

describe('camera snapshot query', () => {
  it('is keyed by ticket id and kept for a minute', () => {
    const q = snapshotQuery(42);
    expect(q.queryKey).toEqual(['snapshot', 42]);
    expect(q.staleTime).toBe(SNAPSHOT_STALE_MS);
    expect(SNAPSHOT_STALE_MS).toBe(60_000);
  });

  it('asks the server again on refresh', async () => {
    getSnapshot.mockResolvedValue({ event_id: 42, snapshot: 'data:image/jpeg;base64,AAA' });
    const client = new QueryClient();
    await client.fetchQuery(snapshotQuery(42));
    await client.refetchQueries({ queryKey: ['snapshot', 42] });
    expect(getSnapshot).toHaveBeenCalledTimes(2);
    expect(getSnapshot).toHaveBeenCalledWith(42);
  });

  it('does not retry a failed snapshot on its own', () => {
    expect(snapshotQuery(1).retry).toBe(false);
  });
});

describe('camera snapshot card', () => {
  it('shows the still with the camera name and a refresh button', () => {
    const html = render();
    expect(html).toContain('src="data:image/jpeg;base64,AAA"');
    expect(html).toContain('alt="Camera snapshot"');
    expect(html).toContain('data-testid="camera-refresh"');
    expect(html).toContain('Image taken at');
    expect(html).not.toContain('<video');
    // Refresh sits above the picture, not under it
    expect(html.indexOf('data-testid="camera-refresh"')).toBeLessThan(html.indexOf('<img'));
  });

  it('offers Watch Live only when the camera can be watched, also when the still failed', () => {
    expect(render()).not.toContain('data-testid="camera-live"');
    expect(render({ onWatchLive: () => {} })).toContain('Watch Live');
    expect(render({ onWatchLive: () => {}, failed: true, src: null })).toContain('Watch Live');
    expect(render({ liveNotice: 'Live video stopped.' })).toContain('Live video stopped.');
  });

  it('shows a loading placeholder while fetching', () => {
    const html = render({ busy: true });
    expect(html).toContain('aria-label="Loading snapshot"');
    expect(html).not.toContain('<img');
  });

  it('shows the offline state with Try Again when the call fails', () => {
    const html = render({ failed: true, src: null });
    expect(html).toContain('Camera offline. No snapshot right now.');
    expect(html).toContain('data-testid="camera-retry"');
    expect(html).not.toContain('data-testid="camera-refresh"');
    expect(html).not.toContain('<img');
  });
});
