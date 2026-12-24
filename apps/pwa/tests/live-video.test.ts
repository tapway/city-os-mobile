// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const startLive = vi.fn();
vi.mock('../src/lib/help-api', () => ({ startLive: (uid: string) => startLive(uid) }));

const stop = vi.fn();
const attachLive = vi.fn();
vi.mock('../src/lib/live-video', async (original) => ({
  ...(await original<typeof import('../src/lib/live-video')>()),
  attachLive: (...a: unknown[]) => attachLive(...a),
}));

const h5Stop = vi.fn();
const attachH5 = vi.fn();
vi.mock('../src/lib/h5player', () => ({ attachH5: (...a: unknown[]) => attachH5(...a) }));

const real = await vi.importActual<typeof import('../src/lib/live-video')>('../src/lib/live-video');
const { LiveVideo } = await import('../src/routes/live-video');

const LINK = { url: '/api/mobile/live/tok/stream.m3u8', expires_in: 600 };
let host: HTMLDivElement;
let root: Root;
const onEnd = vi.fn();
const mount = () => act(async () => { root.render(createElement(LiveVideo, { ticketUid: 'CH-1', onEnd })); });
const video = () => host.querySelector('video')!;

beforeEach(() => {
  vi.useFakeTimers();
  for (const f of [startLive, stop, attachLive, h5Stop, attachH5, onEnd]) f.mockReset();
  startLive.mockResolvedValue(LINK);
  attachLive.mockResolvedValue({ stop });
  attachH5.mockReturnValue({ stop: h5Stop });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('canWatchLive', () => {
  it('needs the camera system reference, not a short code', () => {
    expect(real.canWatchLive('0123456789abcdef0123456789abcdef')).toBe(true);
    for (const id of ['C177', '', null, undefined]) expect(real.canWatchLive(id)).toBe(false);
  });
});

describe('attachLive on an older iPhone (no MediaSource of any kind)', () => {
  it('plays with the browser itself, and stop releases the stream', async () => {
    const v = document.createElement('video');
    v.canPlayType = () => 'maybe';
    v.load = vi.fn();
    const onError = vi.fn();
    const playback = await real.attachLive(v, LINK.url, onError);
    expect(v.getAttribute('src')).toBe(LINK.url);
    v.dispatchEvent(new Event('error'));
    expect(onError).toHaveBeenCalledTimes(1);
    playback.stop();
    expect(v.hasAttribute('src')).toBe(false);
    expect(v.load).toHaveBeenCalled();
  });

  it('rejects when the browser cannot play it', async () => {
    const v = document.createElement('video');
    v.canPlayType = () => '';
    await expect(real.attachLive(v, LINK.url, () => {})).rejects.toThrow();
  });
});

describe('LiveVideo', () => {
  it('asks for a link for the ticket, shows Live once it plays, and stops on leaving', async () => {
    await mount();
    expect(startLive).toHaveBeenCalledWith('CH-1');
    expect(attachLive).toHaveBeenCalledWith(video(), LINK.url, expect.any(Function));
    expect(host.textContent).toContain('Starting live video');
    act(() => { video().dispatchEvent(new Event('playing')); });
    expect(host.textContent).toBe('Live');
    act(() => root.unmount());
    expect(stop).toHaveBeenCalledTimes(1);
    expect(onEnd).not.toHaveBeenCalled();
    root = createRoot(host);
  });

  it('a refused link or a stream that never starts is "failed"', async () => {
    startLive.mockRejectedValue(new Error('404'));
    await mount();
    expect(onEnd.mock.calls).toEqual([['failed']]);
  });

  it('an error after playing is "ended"', async () => {
    await mount();
    act(() => { video().dispatchEvent(new Event('playing')); });
    act(() => attachLive.mock.calls[0][2]());
    expect(onEnd.mock.calls).toEqual([['ended']]);
  });

  it('ends when the link runs out', async () => {
    await mount();
    act(() => { vi.advanceTimersByTime(599_000); });
    expect(onEnd).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1_000); });
    expect(onEnd.mock.calls).toEqual([['ended']]);
  });

  it('ends when the app goes to the background', async () => {
    await mount();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(onEnd.mock.calls).toEqual([['ended']]);
  });
});

describe('LiveVideo with H5player', () => {
  const BOTH = { ...LINK, ws_url: '/wss/openUrl/tok' };
  const player = () => host.querySelector('[data-player]')!.getAttribute('data-player');
  beforeEach(() => startLive.mockResolvedValue(BOTH));

  it('plays with H5player and leaves HLS alone', async () => {
    await mount();
    expect(attachH5.mock.calls[0].slice(0, 2)).toEqual([host.querySelector('[data-testid=live-h5]'), BOTH.ws_url]);
    act(() => attachH5.mock.calls[0][2]());
    expect(host.textContent).toBe('Live');
    await act(async () => { vi.advanceTimersByTime(60_000); });
    expect(player()).toBe('h5');
    expect(attachLive).not.toHaveBeenCalled();
    act(() => root.unmount());
    expect(h5Stop).toHaveBeenCalledTimes(1);
    root = createRoot(host);
  });

  it.each([
    ['fails', () => attachH5.mock.calls[0][3]()],
    ['shows nothing for 10 seconds', () => { vi.advanceTimersByTime(10_000); }],
  ])('switches to HLS when H5player %s', async (_name, trouble) => {
    await mount();
    await act(async () => trouble());
    expect(h5Stop).toHaveBeenCalledTimes(1);
    expect(player()).toBe('hls');
    expect(attachLive).toHaveBeenCalledWith(video(), LINK.url, expect.any(Function));
    act(() => { video().dispatchEvent(new Event('playing')); });
    expect(host.textContent).toBe('Live');
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('switches to HLS when H5player stops after playing', async () => {
    await mount();
    act(() => attachH5.mock.calls[0][2]());
    await act(async () => attachH5.mock.calls[0][3]());
    expect(player()).toBe('hls');
    expect(host.textContent).toContain('Starting live video');
  });

  it('is "failed" when neither can play', async () => {
    startLive.mockResolvedValue({ ...BOTH, url: null });
    await mount();
    await act(async () => attachH5.mock.calls[0][3]());
    expect(onEnd.mock.calls).toEqual([['failed']]);
  });
});
