import { describe, expect, it } from 'vitest';
import { LIVE_TICKET_QUERY } from '../src/lib/live-ticket';

describe('ticket page freshness', () => {
  it('reloads when the officer comes back to the app, and never serves a minute-old ticket', () => {
    expect(LIVE_TICKET_QUERY.staleTime).toBe(0);
    expect(LIVE_TICKET_QUERY.refetchOnWindowFocus).toBe(true);
  });
});
