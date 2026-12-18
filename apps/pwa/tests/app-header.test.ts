import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AppHeader } from '../src/routes/app-header';
import { en } from '../src/i18n/en';
import { ms } from '../src/i18n/ms';

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(resolve(here, '../src/styles.css'), 'utf8');
const headerSrc = readFileSync(resolve(here, '../src/routes/app-header.tsx'), 'utf8');
const rootSrc = readFileSync(resolve(here, '../src/routes/__root.tsx'), 'utf8');

/** The declarations of the first rule for `selector` (outside any @media block). */
function rule(selector: string): string {
  const m = css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`));
  expect(m, `styles.css needs a ${selector} rule`).not.toBeNull();
  return m![1]!;
}

describe('AppHeader markup', () => {
  const html = renderToStaticMarkup(createElement(AppHeader));

  it('shows the title only: no language switch, bell or Sign Out', () => {
    expect(html).toContain(en['app.header']);
    expect(html).not.toContain('>EN<');
    expect(html).not.toContain(en['app.signOut']);
    expect(html).not.toContain('<a');
    expect(html).not.toContain('<button');
  });

  it('the title is one element the CSS can ellipsize', () => {
    expect(html).toMatch(/<span class="topbar-title"[^>]*>City OS Operations<\/span>/);
  });

  it('has a Bahasa Melayu title', () => {
    expect(ms['app.header']).not.toBe(en['app.header']);
  });
});

describe('header stays on one line (360px and up)', () => {
  it('the Konsta navbar is used and the title shrinks to an ellipsis instead of wrapping', () => {
    expect(headerSrc).toMatch(/<Navbar\b/);
    const title = rule('.topbar-title');
    expect(title).toMatch(/min-width:\s*0/);
    expect(title).toMatch(/white-space:\s*nowrap/);
    expect(title).toMatch(/overflow:\s*hidden/);
    expect(title).toMatch(/text-overflow:\s*ellipsis/);
    expect(rule('.topbar-title')).toMatch(/font-size:\s*1[2-9]px/);
  });

  it('the root layout uses AppHeader rather than an inline header', () => {
    expect(rootSrc).toMatch(/<AppHeader\b/);
    expect(rootSrc).not.toMatch(/<header\b/);
  });
});

describe('bottom dock', () => {
  it('has Work, Report, Alerts and Profile, and no Attendance', () => {
    expect(rootSrc).toMatch(/isActive\('\/tickets'\)/);
    expect(rootSrc).toMatch(/isActive\('\/create-ticket'\)/);
    expect(rootSrc).toMatch(/isActive\('\/notifications'\)/);
    expect(rootSrc).toMatch(/isActive\('\/profile'\)/);
    expect(rootSrc).not.toMatch(/attendance/);
    expect(en['nav.tickets']).toBe('Work');
  });
});
