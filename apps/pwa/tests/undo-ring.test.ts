import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { UndoRing } from '../src/routes/undo-ring';
import { VERIFY_HOLD_MS } from '../src/lib/pending-verify';

describe('UndoRing', () => {
  it('undoRing_drainsOverHoldTime_matchesSendDelay', () => {
    const html = renderToStaticMarkup(createElement(UndoRing, { ms: VERIFY_HOLD_MS }));
    expect(VERIFY_HOLD_MS).toBe(5000);
    expect(html).toContain('data-testid="verify-undo-ring"');
    expect(html).toContain('class="undo-ring-arc"');
    expect(html).toContain('animation-duration:5000ms');
  });

  it('undoRing_isDecorative_hiddenFromScreenReaders', () => {
    const html = renderToStaticMarkup(createElement(UndoRing, { ms: 5000 }));
    expect(html).toContain('aria-hidden="true"');
  });
});
