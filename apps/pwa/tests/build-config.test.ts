import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import config from '../vite.config';
import { pwaOptions, apiProxy } from '../vite.shared';

const EXPECTED_PROXY = {
  '/api': { target: 'http://127.0.0.1:8002', changeOrigin: true },
  '/auth': { target: 'http://127.0.0.1:8002', changeOrigin: true },
  '^/(wss/|media($|\\?))': { target: 'http://127.0.0.1:8002', changeOrigin: true, ws: true },
};

describe('vite config: production build (M6)', () => {
  it('server and preview share the same API proxy', () => {
    expect(apiProxy).toEqual(EXPECTED_PROXY);
    expect(config.server?.proxy).toEqual(EXPECTED_PROXY);
    expect(config.preview?.proxy).toEqual(EXPECTED_PROXY);
  });
  it('binds 127.0.0.1 with a strict port on both', () => {
    for (const s of [config.server, config.preview]) {
      expect(s?.host).toBe('127.0.0.1');
      expect(s?.strictPort).toBe(true);
      expect(s?.port).toBe(5173);
    }
  });
  it('allows only local hosts on preview unless VITE_ALLOWED_HOSTS adds more', () => {
    const hosts = config.preview?.allowedHosts as string[];
    expect(hosts).toEqual(expect.arrayContaining(['localhost', '127.0.0.1']));
    expect(hosts.some((h) => h.endsWith('.ts.net'))).toBe(false);
  });
  it('auto-updates the service worker and registers it from main.tsx', () => {
    expect(pwaOptions.registerType).toBe('autoUpdate');
    expect(pwaOptions.injectRegister).toBe(false);
    expect(config.build?.sourcemap).toBe('hidden');
  });
});

describe('service worker + registration source (M6)', () => {
  const src = (f: string) => readFileSync(resolve(__dirname, '../src', f), 'utf8');
  it('sw.ts activates immediately and serves the shell for navigations', () => {
    const sw = src('sw.ts');
    expect(sw).toMatch(/skipWaiting\(\)/);
    expect(sw).toMatch(/clientsClaim\(\)/);
    expect(sw).toMatch(/cleanupOutdatedCaches\(\)/);
    expect(sw).toMatch(/createHandlerBoundToURL\('\/index\.html'\)/);
    expect(sw).toMatch(/denylist:\s*\[\/\^\\\/api\\\//);
    expect(sw).toMatch(/\/\^\\\/auth\\\//);
    expect(sw).toMatch(/ignoreURLParametersMatching:\s*\[\/\^utm_\/,\s*\/\^source\$\/\]/);
    expect(sw).not.toMatch(/SKIP_WAITING/);
  });
  it('main.tsx registers the worker immediately', () => {
    const main = src('main.tsx');
    expect(main).toContain("from 'virtual:pwa-register'");
    expect(main).toMatch(/registerSW\(\{\s*immediate:\s*true\s*\}\)/);
    expect(main).toContain('/// <reference types="vite-plugin-pwa/client" />');
  });
  it('workbox-core and workbox-window are explicit dependencies', () => {
    const pkg = JSON.parse(readFileSync(resolve(__dirname, '../package.json'), 'utf8'));
    expect(pkg.devDependencies['workbox-core']).toBeTruthy();
    // virtual:pwa-register imports workbox-window; without it the build fails.
    expect(pkg.devDependencies['workbox-window']).toBeTruthy();
  });
});

describe('web app manifest shortcuts', () => {
  it('manifestShortcuts_noRemovedAttendancePage', () => {
    const manifest = pwaOptions.manifest as { shortcuts?: { url: string }[] };
    expect(manifest.shortcuts?.map((s) => s.url)).toEqual(['/tickets']);
  });
});

describe('app icons', () => {
  // The first icons were blank squares; phones and Cloudflare cache icon URLs for hours,
  // so the real icon lives at new names a cached blank copy cannot answer for.
  const OLD = ['/icons/192.png', '/icons/512.png', '/icons/maskable-512.png', '/icons/apple-touch-icon.png', '/icons/icon.svg'];
  const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
  const manifest = pwaOptions.manifest as { icons: { src: string }[] };
  const linked = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*href="([^"]+)"/g)].map((m) => m[1]!);

  it('appIcons_useNewNames_thatExistInPublic', () => {
    const srcs = [...manifest.icons.map((i) => i.src), ...linked];
    expect(srcs.length).toBeGreaterThan(3);
    for (const src of srcs) {
      expect(OLD, src).not.toContain(src);
      expect(() => readFileSync(resolve(__dirname, '../public' + src)), src).not.toThrow();
    }
  });
});
