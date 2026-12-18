import { describe, expect, it } from 'vitest';
import { LOCK_AFTER_MS, lockCredential, saveLock, clearLock, lockOnReturn } from '../src/lib/app-lock';

const store = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
};

describe('app lock', () => {
  it('is off until turned on', () => {
    expect(lockCredential('ali', store())).toBeNull();
  });

  it('belongs to the officer who turned it on', () => {
    const s = store();
    saveLock('ali', 'cred-1', s);
    expect(lockCredential('ali', s)).toBe('cred-1');
    expect(lockCredential('siti', s)).toBeNull();
    expect(lockCredential(null, s)).toBeNull();
  });

  it('turns off', () => {
    const s = store();
    saveLock('ali', 'cred-1', s);
    clearLock(s);
    expect(lockCredential('ali', s)).toBeNull();
  });

  it('ignores a damaged setting', () => {
    const s = store();
    s.setItem('appLock', '{not json');
    expect(lockCredential('ali', s)).toBeNull();
  });

  it('locks again only after five minutes away', () => {
    expect(LOCK_AFTER_MS).toBe(5 * 60 * 1000);
    expect(lockOnReturn(null, 1_000_000)).toBe(false);
    expect(lockOnReturn(1_000_000, 1_000_000 + LOCK_AFTER_MS - 1)).toBe(false);
    expect(lockOnReturn(1_000_000, 1_000_000 + LOCK_AFTER_MS)).toBe(true);
  });
});
