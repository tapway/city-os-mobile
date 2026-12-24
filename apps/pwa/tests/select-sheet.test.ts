import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SelectOptions, alphabetical } from '../src/routes/select-sheet';

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(resolve(here, '../src/styles.css'), 'utf8');

const groups = [
  { label: 'Traffic', options: [
    { value: 'a', label: 'Accident' },
    { value: 'b', label: 'Obstacle on Road (tent, fallen pole, fallen tree, barrier)' },
  ] },
  { label: 'Drainage', options: [{ value: 'c', label: 'Blocked Drain' }] },
];

const render = (value = 'b') =>
  renderToStaticMarkup(createElement(SelectOptions, { id: 'incident-type', groups, value, onPick: () => {} }));

describe('dropdown sheet', () => {
  it('selectOptions_longLabel_staysLeftAligned', () => {
    const html = render();
    const rows = html.match(/<button[^>]*data-testid="incident-type-option"[^>]*>/g) ?? [];
    expect(rows).toHaveLength(3);
    for (const r of rows) expect(r).toMatch(/text-left/);
  });

  it('selectOptions_groups_showPlainHeadingsNotCards', () => {
    const html = render();
    expect(html).toContain('Traffic');
    expect(html).toContain('Drainage');
    expect(html).not.toMatch(/k-list/);
  });

  it('selectOptions_chosenOption_isPressedWithCheck', () => {
    const html = render('b');
    expect(html).toMatch(/data-value="b"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-value="b"/);
    expect((html.match(/aria-pressed="true"/g) ?? []).length).toBe(1);
    expect(html).toMatch(/<svg/);
  });
});

describe('priority tabs', () => {
  it('segmentedHighlight_slidesWithEase_betweenChoices', () => {
    expect(css).toMatch(/\.k-segmented\s*>\s*span\.absolute\s*\{[^}]*transition:[^}]*transform\s+\d{3}ms/);
  });
});

describe('incident type order', () => {
  it('alphabetical_mixedGroups_oneListAtoZ', () => {
    const opts = [{ value: '1', label: 'Traffic Light Fault' }, { value: '2', label: 'accident' }, { value: '3', label: 'Blocked Drain' }];
    expect(alphabetical(opts, 'en').map((o) => o.label)).toEqual(['accident', 'Blocked Drain', 'Traffic Light Fault']);
  });
});

describe('priority tab press', () => {
  it('segmentedButton_pressed_drawsNoRippleOrShade', () => {
    // Konsta forces the wave on with display: block !important, so ours must be !important too.
    expect(css).toMatch(/\.k-segmented[^{]*k-touch-ripple-wave[^{]*\{[^}]*display:\s*none\s*!important/);
    expect(css).toMatch(/\.k-segmented[^{]*\.k-button[^{]*\{[^}]*-webkit-tap-highlight-color:\s*transparent/);
    expect(css).toMatch(/\.k-segmented[^{]*\.k-button:active[^{]*\{[^}]*background(-color)?:\s*transparent/);
  });
});
