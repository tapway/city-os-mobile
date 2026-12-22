import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { UndoRing, secondsLeft } from '../src/routes/undo-ring';
import { VERIFY_HOLD_MS } from '../src/lib/pending-verify';

describe('UndoRing', () => {
  it('undoRing_drainsOverHoldTime_matchesSendDelay', () => {
    const html = renderToStaticMarkup(createElement(UndoRing, { ms: VERIFY_HOLD_MS }));
    expect(VERIFY_HOLD_MS).toBe(5000);
    expect(html).toContain('data-testid="verify-undo-ring"');
    expect(html).toContain('class="undo-ring-arc"');
    expect(html).toContain('animation-duration:5000ms');
  });

  it('undoRing_startsAtFullSeconds_digitInsideRing', () => {
    const html = renderToStaticMarkup(createElement(UndoRing, { ms: 5000 }));
    expect(html).toMatch(/<span[^>]*class="undo-ring-digit"[^>]*>5<\/span>/);
  });

  it('undoRing_secondsLeft_roundsUp', () => {
    expect(secondsLeft(5000, 0)).toBe(5);
    expect(secondsLeft(5000, 1)).toBe(5);
    expect(secondsLeft(5000, 1000)).toBe(4);
    expect(secondsLeft(5000, 4999)).toBe(1);
    expect(secondsLeft(5000, 6000)).toBe(0);
  });

  it('undoRing_isDecorative_hiddenFromScreenReaders', () => {
    const html = renderToStaticMarkup(createElement(UndoRing, { ms: 5000 }));
    expect(html).toContain('aria-hidden="true"');
  });
});
