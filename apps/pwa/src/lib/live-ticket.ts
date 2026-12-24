/** A ticket changes while the officer is away (another person assigns, verifies or closes it),
 *  so its page reloads on return instead of showing what was true a minute ago. */
export const LIVE_TICKET_QUERY = { staleTime: 0, refetchOnWindowFocus: true } as const;
