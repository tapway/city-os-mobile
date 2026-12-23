import { describe, it, expect } from 'vitest';
import { resolveDefaultView, type DefaultView } from '../src/lib/ticket-filters';

const eng = ['handling_staff'];
const pending = { settled: false, count: null };

/** Drive the view like tickets.tsx does: feed probe states, carrying the latch forward. */
function run(roles: string[], states: { settled: boolean; count: number | null }[]) {
  let latched: DefaultView | null = null;
  return states.map((p) => {
    const r = resolveDefaultView(latched, roles, p);
    latched = r.latched;
    return r;
  });
}

describe('resolveDefaultView (probe wiring)', () => {
  it('pending probe: All shown, loading (skeleton), nothing latched', () => {
    expect(run(eng, [pending])[0]).toEqual({ view: 'all', latched: null, probing: true });
  });
  it('resolved non-empty: New', () => {
    expect(run(eng, [pending, { settled: true, count: 3 }]).map((r) => r.view)).toEqual(['all', 'new']);
  });
  it.each([
    ['empty', { settled: true, count: 0 }],
    ['failed / offline (no count)', { settled: true, count: null }],
  ])('resolved %s: All', (_n, p) => {
    const r = run(eng, [pending, p]);
    expect(r[1]).toEqual({ view: 'all', latched: 'all', probing: false });
  });
  it('a later refetch does not flip the view (accepting the last ticket stays on New)', () => {
    const r = run(eng, [pending, { settled: true, count: 1 }, { settled: true, count: 0 }, { settled: false, count: null }]);
    expect(r.map((x) => x.view)).toEqual(['all', 'new', 'new', 'new']);
    expect(r[3]!.probing).toBe(false);
  });
  it('a new dispatch ticket does not flip a latched All to New', () => {
    const r = run(eng, [pending, { settled: true, count: 0 }, { settled: true, count: 4 }]);
    expect(r.map((x) => x.view)).toEqual(['all', 'all', 'all']);
  });
  it('non-engineers: All, never probing', () => {
    expect(run(['intake'], [pending, { settled: true, count: 9 }])).toEqual([
      { view: 'all', latched: null, probing: false },
      { view: 'all', latched: null, probing: false },
    ]);
  });
  it('the handle permission alone counts as an engineer (#41)', () => {
    expect(run(['help:tickets:handle'], [pending])[0]).toEqual({ view: 'all', latched: null, probing: true });
  });
});
