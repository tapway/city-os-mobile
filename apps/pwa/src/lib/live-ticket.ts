/** A ticket changes while the officer is away (another person assigns, verifies or closes it),
 *  so its page reloads on return instead of showing what was true a minute ago. */
export const LIVE_TICKET_QUERY = { staleTime: 0, refetchOnWindowFocus: true } as const;

/** Reload the ticket and its activity together. */
export async function refreshTicketPage(
  client: { invalidateQueries: (filters: { queryKey: unknown[] }) => Promise<unknown> },
  uid: string,
): Promise<void> {
  await Promise.all([
    client.invalidateQueries({ queryKey: ['ticket', uid] }),
    client.invalidateQueries({ queryKey: ['timeline', uid] }),
  ]);
}
