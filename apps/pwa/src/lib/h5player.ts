/**
 * Live camera video with Hikvision's H5player, as in the City Help web app
 * (frontend/src/lib/hikplayer.ts there). The player's files are in public/h5player and
 * load only on Watch Live. It opens two sockets on our own address: the one given here,
 * and /media, which it picks by itself. The BFF relays both.
 */
import type { Playback } from './live-video';

const BASE = '/h5player/';

interface Plugin {
  JS_SetWindowControlCallback(callbacks: {
    firstFrameDisplay?: () => void;
    pluginErrorHandler?: () => void;
    StreamEnd?: () => void;
  }): void;
  JS_Play(url: string, config: object, index: number): Promise<unknown>;
  JS_CloseSound(index: number): unknown;
  JS_Stop(index: number): unknown;
  JS_Destroy?(): unknown;
}

declare global {
  interface Window {
    JSPlugin?: new (options: object) => Plugin;
  }
}

let loading: Promise<void> | null = null;

function load(): Promise<void> {
  if (window.JSPlugin) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${BASE}h5player.min.js`;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null; // the next try downloads it again
      script.remove();
      reject(new Error('H5player did not load'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

let nextId = 0;

/** Plays into `box`. `onFail` is called at most once: it could not start, or it stopped. */
export function attachH5(box: HTMLElement, path: string, onFrame: () => void, onFail: () => void): Playback {
  let done = false;
  let plugin: Plugin | null = null;
  const fail = () => {
    if (done) return;
    done = true;
    onFail();
  };
  box.id ||= `h5player-${++nextId}`; // the player finds its box by id
  load()
    .then(() => {
      if (done || !window.JSPlugin) return fail();
      plugin = new window.JSPlugin({
        szId: box.id, szBasePath: BASE, iMaxSplit: 1, iCurrentSplit: 1, openDebug: false, mseWorkerEnable: false,
        // No yellow frame around the picture: that marks the chosen window on a video wall.
        oStyle: { border: '#000', borderSelect: '#000' },
      });
      plugin.JS_SetWindowControlCallback({
        firstFrameDisplay: () => { if (!done) onFrame(); },
        pluginErrorHandler: fail,
        StreamEnd: fail,
      });
      try { plugin.JS_CloseSound(0); } catch { /* no sound track */ }
      const url = `${location.origin.replace(/^http/, 'ws')}${path}`;
      // 0: the browser decodes. 1: the player decodes, for iPhones, which have no MediaSource.
      const mode = 'MediaSource' in window ? 0 : 1;
      return plugin.JS_Play(url, { playURL: url, mode, keepDecoder: 0, PlayBackMode: 1, token: '' }, 0);
    })
    .catch(fail);
  return {
    stop: () => {
      done = true;
      try {
        if (plugin?.JS_Destroy) plugin.JS_Destroy();
        else plugin?.JS_Stop(0);
      } catch { /* it never started */ }
      box.replaceChildren();
    },
  };
}
