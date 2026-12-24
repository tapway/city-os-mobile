// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { clearDraft, loadDraft, type ReportDraft } from '../src/lib/report-draft';
import { useDraftAutosave } from '../src/hooks/useDraftAutosave';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const USER = 'officer1';
const typed: ReportDraft = {
  title: 'Pothole on Jalan Ampang',
  description: '',
  incidentTypeCode: '',
  urgency: 'medium',
  reporterName: '',
  reporterContact: '',
  camera: null,
  photos: [],
};

let stop: () => void = () => undefined;
let rerender: () => void = () => undefined;
function Form() {
  const [, setTick] = useState(0);
  rerender = () => setTick((n) => n + 1);
  stop = useDraftAutosave(USER, true, typed, [typed.title]);
  return null;
}

let setUser: (u: string | null) => void = () => undefined;
/** The session's user arrives after the first render, as on a real page load. */
function LateUserForm() {
  const [user, set] = useState<string | null>(null);
  setUser = set;
  useDraftAutosave(user, true, typed, [typed.title]);
  return null;
}

let root: Root;
function mount() {
  root = createRoot(document.createElement('div'));
  act(() => root.render(createElement(Form)));
}
/** Let the IndexedDB write finish. */
const settle = () => new Promise((r) => setTimeout(r, 50));

afterEach(async () => {
  await clearDraft(USER);
});

describe('useDraftAutosave', () => {
  it('saves the unsent report when the page closes', async () => {
    mount();
    act(() => root.unmount());
    await settle();
    expect((await loadDraft(USER))?.title).toBe(typed.title);
  });

  it('leaves no stored draft after Submit and the page closes', async () => {
    mount();
    // What Submit does: stop saving and delete the draft; then the page renders once more and closes.
    act(() => stop());
    await clearDraft(USER);
    act(() => rerender());
    act(() => root.unmount());
    await settle();
    expect(await loadDraft(USER)).toBeNull();
  });

  it('saves under the user who arrived after the first render', async () => {
    root = createRoot(document.createElement('div'));
    act(() => root.render(createElement(LateUserForm)));
    act(() => setUser(USER));
    act(() => root.unmount());
    await settle();
    expect((await loadDraft(USER))?.title).toBe(typed.title);
  });
});
