import { describe, expect, it, vi } from 'vitest';
import { LIVE_TICKET_QUERY, refreshTicketPage } from '../src/lib/live-ticket';

describe('ticket page freshness', () => {
  it('reloads when the officer comes back to the app, and never serves a minute-old ticket', () => {
    expect(LIVE_TICKET_QUERY.staleTime).toBe(0);
    expect(LIVE_TICKET_QUERY.refetchOnWindowFocus).toBe(true);
  });

  it('refresh reloads the ticket and its activity', async () => {
    const calls: unknown[] = [];
    const client = { invalidateQueries: vi.fn(async (f: unknown) => void calls.push(f)) };
    await refreshTicketPage(client, 'CH-2026-01393');
    expect(calls).toEqual([{ queryKey: ['ticket', 'CH-2026-01393'] }, { queryKey: ['timeline', 'CH-2026-01393'] }]);
  });
});
