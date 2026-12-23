/** M7 test id: `tickets-filter-{id with - for _}` (new, in-progress, done, ...). */
export function filterTestId(f: { id: string }): string {
  return `tickets-filter-${f.id.replace(/_/g, '-')}`;
}

/** Handling staff by role name or by the permission a city's own role grants (#41). */
const handles = (roles: readonly string[] | undefined): boolean =>
  !!roles?.some((r) => r === 'handling_staff' || r === 'help:tickets:handle');

/**
 * Role-based default for the ticket list: handling staff see their own tickets under All,
 * everyone else sees every ticket.
 *
 * Handling staff open on New only when a probe of that list found tickets
 * (`toAcceptCount` > 0). Since City Help T1.20 the server scopes state=dispatch
 * to the caller's own department for handling staff (fail-closed), so a
 * non-empty answer is theirs to accept. An empty, failed, offline or still
 * pending probe (null/undefined) falls back to All, so the screen never opens
 * empty or on a stale guess. Ruling M-8 had reverted this while dispatch was
 * unscoped.
 */
export function defaultTicketFilter(
  roles: readonly string[] | undefined,
  probe: { toAcceptCount?: number | null } = {},
): 'new' | 'all' {
  if (!handles(roles)) return 'all';
  return (probe.toAcceptCount ?? 0) > 0 ? 'new' : 'all';
}

export type DefaultView = 'new' | 'all';

/**
 * The default view with a latch. Until the New probe settles an engineer
 * sees All (loading); the first settled answer is latched and never revisited,
 * so accepting the last ticket does not bounce the screen to All and a new
 * dispatch ticket does not pull an engineer off All mid-session. The caller
 * stores `latched` and passes it back in.
 */
export function resolveDefaultView(
  latched: DefaultView | null,
  roles: readonly string[] | undefined,
  probe: { settled: boolean; count: number | null },
): { view: DefaultView; latched: DefaultView | null; probing: boolean } {
  if (!handles(roles)) return { view: 'all', latched: null, probing: false };
  if (latched) return { view: latched, latched, probing: false };
  if (!probe.settled) return { view: 'all', latched: null, probing: true };
  const view = defaultTicketFilter(roles, { toAcceptCount: probe.count });
  return { view, latched: view, probing: false };
}
