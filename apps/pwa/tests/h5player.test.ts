// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachH5 } from '../src/lib/h5player';

type Callbacks = { firstFrameDisplay: () => void; pluginErrorHandler: () => void; StreamEnd: () => void };
const play = vi.fn();
const destroy = vi.fn();
let callbacks: Callbacks;
class Plugin {
  constructor(public options: { szId: string }) {
    if (!document.getElementById(options.szId)) throw new Error('no box');
  }
  JS_SetWindowControlCallback(c: Callbacks) { callbacks = c; }
  JS_CloseSound() { throw new Error('no sound'); }
  JS_Play = play;
  JS_Stop() {}
  JS_Destroy = destroy;
}

let box: HTMLDivElement;
const onFrame = vi.fn();
const onFail = vi.fn();
const start = async () => {
  const playback = attachH5(box, '/wss/openUrl/tok?a=1', onFrame, onFail);
  await new Promise((r) => setTimeout(r, 0));
  return playback;
};

beforeEach(() => {
  for (const f of [play, destroy, onFrame, onFail]) f.mockReset();
  play.mockResolvedValue(undefined);
  window.JSPlugin = Plugin as never;
  box = document.body.appendChild(document.createElement('div'));
});
afterEach(() => {
  vi.unstubAllGlobals();
  box.remove();
  document.head.replaceChildren();
});

describe('attachH5', () => {
  it('opens the socket on our own address, and lets the player decode when there is no MediaSource', async () => {
    const playback = await start();
    const url = 'ws://localhost:3000/wss/openUrl/tok?a=1';
    expect(play).toHaveBeenLastCalledWith(url, expect.objectContaining({ playURL: url, mode: 1 }), 0);
    callbacks.firstFrameDisplay();
    expect(onFrame).toHaveBeenCalledTimes(1);
    box.append(document.createElement('canvas'));
    playback.stop();
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(box.childElementCount).toBe(0);
    vi.stubGlobal('MediaSource', class {});
    await start();
    expect(play).toHaveBeenLastCalledWith(url, expect.objectContaining({ mode: 0 }), 0);
  });

  it('reports trouble once, and nothing after it was stopped', async () => {
    await start();
    callbacks.pluginErrorHandler();
    callbacks.StreamEnd();
    expect(onFail).toHaveBeenCalledTimes(1);
    (await start()).stop();
    callbacks.StreamEnd();
    callbacks.firstFrameDisplay();
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFrame).not.toHaveBeenCalled();
  });

  it('reports a player that refuses to play', async () => {
    play.mockRejectedValue(new Error('x'));
    await start();
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it('reports a player that does not download, and downloads it again next time', async () => {
    window.JSPlugin = undefined;
    for (let n = 1; n <= 2; n++) {
      attachH5(box, '/wss/openUrl/tok', onFrame, onFail);
      const script = document.head.querySelector('script')!;
      expect(script.getAttribute('src')).toBe('/h5player/h5player.min.js');
      script.dispatchEvent(new Event('error'));
      await new Promise((r) => setTimeout(r, 0));
      expect(onFail).toHaveBeenCalledTimes(n);
    }
  });
});
