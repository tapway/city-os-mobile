import { describe, expect, it } from 'vitest';
import { applyTheme, getTheme, setTheme } from '../src/lib/theme';

const store = (initial?: string) => {
  const data = new Map<string, string>(initial ? [['theme', initial]] : []);
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const root = () => {
  const classes = new Set<string>();
  return { classList: { toggle: (c: string, on: boolean) => void (on ? classes.add(c) : classes.delete(c)), contains: (c: string) => classes.has(c) } };
};

describe('theme', () => {
  it('starts light', () => {
    expect(getTheme(store())).toBe('light');
  });

  it('remembers dark, and ignores anything else', () => {
    expect(getTheme(store('dark'))).toBe('dark');
    expect(getTheme(store('purple'))).toBe('light');
  });

  it('puts the dark class on the page only when dark', () => {
    const el = root();
    applyTheme('dark', el);
    expect(el.classList.contains('dark')).toBe(true);
    applyTheme('light', el);
    expect(el.classList.contains('dark')).toBe(false);
  });

  it('saves the choice', () => {
    const s = store();
    setTheme('dark', s, root());
    expect(getTheme(s)).toBe('dark');
  });
});
