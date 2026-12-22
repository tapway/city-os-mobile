import { placeLabel } from '../lib/ticket-text';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { BadgeCheck, CheckCircle2, ChevronDown, CircleDot, Clock, Inbox, Loader, MapPin, Search, SearchX } from 'lucide-react';
import {
  Actions, ActionsButton, ActionsGroup, ActionsLabel, Block, Button, Chip, List, ListInput, ListItem, Segmented, SegmentedButton, Toast,
} from 'konsta/react';
import { listTickets, MAX_QUERY_LENGTH, clampChars, verifyTicket, type TicketListItem } from '../lib/help-api';
import { createPendingVerify, type VerifyAction } from '../lib/pending-verify';
import { VerifyRow, canVerifySwipe } from './verify-row';
import { getAccessToken, getSessionUser } from '../lib/auth';
import { canCreateTickets } from '../lib/permissions';
import { filterTestId, resolveDefaultView, type DefaultView } from '../lib/ticket-filters';
import { INBOXES, inboxRoles, type InboxRole } from '../lib/work-inbox';
import { lastWorkRole, rememberWorkRole } from '../lib/map-pins';
import { TIME_RANGES, inRange, type TimeRange } from '../lib/time-range';
import { slaInfo } from '../lib/sla-text';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useLang } from '../i18n/react';
import { statusLabel } from '../i18n/labels';

const STATUS_STYLE: Record<string, [string, typeof CircleDot]> = {
  OPEN: ['st-new', CircleDot],
  VERIFIED: ['st-new', CircleDot],
  ASSIGNED: ['st-new', CheckCircle2],
  IN_PROGRESS: ['st-progress', Loader],
  RESOLVED: ['st-done', CheckCircle2],
  CLOSED: ['st-done', BadgeCheck],
};

const SELECTED_CHIP = {
  fillBgMaterial: 'bg-md-light-secondary-container dark:bg-md-dark-secondary-container',
  fillTextMaterial: 'text-md-light-on-secondary-container dark:text-md-dark-on-secondary-container',
};

/** Work tab: the inbox for the user's role, with a role switch when they hold several. */
export function TicketsPage() {
  const navigate = useNavigate();
  const roles = getSessionUser()?.roles;
  const found = inboxRoles(roles);
  // A user with none of the five roles still gets a list; the server decides what they may read.
  const inboxes: InboxRole[] = found.length ? found : [canCreateTickets(roles) ? 'operator' : 'supervisor'];
  const [role, setRoleState] = useState<InboxRole>(() => lastWorkRole(inboxes) ?? inboxes[0]!);
  const setRole = (r: InboxRole) => {
    rememberWorkRole(r);
    setRoleState(r);
  };

  useEffect(() => {
    if (!getAccessToken()) navigate({ to: '/login' });
  }, [navigate]);

  // Keyed so chips, search and time range reset on a role switch.
  return <WorkInbox key={role} role={role} roles={inboxes} setRole={setRole} />;
}

function WorkInbox({ role, roles, setRole }: { role: InboxRole; roles: InboxRole[]; setRole: (r: InboxRole) => void }) {
  const { t, lang } = useLang();
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const inbox = INBOXES[role];
  const verify = useVerifySwipes(() => void queryClient.invalidateQueries({ queryKey: ['tickets'] }));
  const sessionRoles = getSessionUser()?.roles;
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [range, setRange] = useState<TimeRange>('all');
  const [rangeOpen, setRangeOpen] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  // No date filter on the server yet (tapway/city-help-2.0#398): load the maximum page while a range is set.
  const limit = range === 'all' ? 50 : 200;

  const results = useQueries({
    queries: inbox.chips.map((chip) => ({
      queryKey: ['tickets', role, chip.id, debouncedSearch, limit],
      queryFn: () => listTickets({ ...chip.params, q: debouncedSearch, limit }),
      enabled: !!getAccessToken(),
    })),
  });

  // Engineers open on New only when something waits to be accepted (latched, see resolveDefaultView).
  const latchedRef = useRef<DefaultView | null>(null);
  let defaultChip = inbox.chips[0]!.id;
  let probing = false;
  if (role === 'engineer') {
    const probe = results[0]!;
    const settled = probe.isSuccess || probe.isError || probe.fetchStatus === 'paused';
    const resolved = resolveDefaultView(latchedRef.current, sessionRoles, { settled, count: probe.data?.total ?? null });
    latchedRef.current = resolved.latched;
    probing = chosen === null && resolved.probing;
    defaultChip = resolved.view === 'new' ? 'new' : 'in_progress';
  }
  const activeId = chosen ?? defaultChip;
  const activeIndex = Math.max(0, inbox.chips.findIndex((c) => c.id === activeId));
  const activeChip = inbox.chips[activeIndex]!;
  const active = results[activeIndex]!;

  const now = new Date();
  const inWindow = (tk: TicketListItem) => inRange(tk, range, now);
  const countOf = (i: number) => {
    const data = results[i]?.data;
    if (!data) return null;
    return range === 'all' ? data.total : data.items.filter(inWindow).length;
  };
  const tickets = (active.data?.items ?? []).filter((tk) => inWindow(tk) && !verify.hidden.has(tk.ticket_uid));
  const isLoading = active.isLoading || probing;
  const error = active.error;
  const searching = debouncedSearch.trim().length > 0;
  const rangeLabel = t(TIME_RANGES.find((r) => r.id === range)!.labelKey);

  const chipRowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    chipRowRef.current
      ?.querySelector<HTMLElement>('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeChip.id]);

  return (
    <div className="pb-4">
      <Block className="!mb-0 !mt-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="m-0 text-2xl font-semibold leading-tight">{roles.length > 1 ? t('nav.tickets') : t(inbox.titleKey)}</h1>
          <div className="text-sm ink-muted">
            {roles.length > 1 ? t('work.workingAs', { role: t(inbox.labelKey) }) : t(inbox.labelKey)}
          </div>
        </div>
        {!searchOpen && (
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label={t('work.searchOpen')}
            data-testid="work-search-open"
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
          >
            <Search size={24} aria-hidden="true" />
          </button>
        )}
      </Block>

      {searchOpen && (
        <List strong inset className="!my-2">
          <ListInput
            type="search"
            inputId="ticket-search"
            label={t('tickets.searchLabel')}
            value={search}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setSearch(clampChars(e.target.value, MAX_QUERY_LENGTH))}
            maxLength={MAX_QUERY_LENGTH}
            placeholder={t('tickets.searchPlaceholder')}
            autoComplete="off"
            autoFocus
            clearButton={!!search}
            onClear={() => setSearch('')}
          />
          <li className="flex justify-end px-4 pb-2">
            <Button inline clear small onClick={() => { setSearchOpen(false); setSearch(''); }}>
              {t('work.searchCancel')}
            </Button>
          </li>
        </List>
      )}

      {roles.length > 1 && (
        <div className="px-4 pt-3">
          <Segmented strong rounded role="group" aria-label={t('work.switchRole')}>
            {roles.map((id) => (
              <SegmentedButton
                key={id}
                active={role === id}
                aria-pressed={role === id}
                onClick={() => setRole(id)}
                className="!min-h-11"
                data-testid={`work-role-${id}`}
              >
                {t(INBOXES[id].titleKey)}
              </SegmentedButton>
            ))}
          </Segmented>
        </div>
      )}

      {!online && (
        <Block strong inset role="status" className="!my-3">
          <p className="text-sm" style={{ color: 'var(--danger)' }}>{t('offline.listNotice')}</p>
          {role === 'operator' && <p className="mt-1 text-sm" style={{ color: 'var(--danger)' }}>{t('verify.offline')}</p>}
        </Block>
      )}

      <div className="chip-row" role="group" aria-label={t('work.filterAria')} ref={chipRowRef}>
        <Chip
          component="button"
          outline={range === 'all'}
          onClick={() => setRangeOpen(true)}
          aria-haspopup="dialog"
          aria-label={t('work.rangeAria', { range: rangeLabel })}
          className="!h-9 shrink-0"
          colors={range !== 'all' ? SELECTED_CHIP : undefined}
          data-testid="work-range"
        >
          {rangeLabel} <ChevronDown size={16} aria-hidden="true" className="ml-1" />
        </Chip>
        <span className="w-px shrink-0 self-stretch bg-black/15 dark:bg-white/15" aria-hidden="true" />
        {inbox.chips.map((chip, i) => {
          const on = chip.id === activeChip.id;
          const count = countOf(i);
          return (
            <Chip
              key={chip.id}
              component="button"
              outline={!on}
              aria-pressed={on}
              onClick={() => setChosen(chip.id)}
              className="!h-9 shrink-0"
              colors={on ? SELECTED_CHIP : undefined}
              data-testid={filterTestId(chip)}
            >
              {t(chip.labelKey)}
              {count !== null && <span className="num ml-1 opacity-80">{count}</span>}
            </Chip>
          );
        })}
      </div>

      {isLoading && (
        <div aria-busy="true" aria-label={t('tickets.loading')}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="mx-4 my-4 space-y-2">
              <div className="skeleton h-5 w-3/4" />
              <div className="skeleton h-4 w-1/2" />
            </div>
          ))}
        </div>
      )}

      {error && !isLoading && (
        <Block strong inset>
          <p role="alert" className="mb-3 text-sm" style={{ color: 'var(--danger)' }}>
            {t('tickets.loadError', { message: (error as Error).message })}
          </p>
          <Button rounded large onClick={() => active.refetch()}>{t('tickets.retry')}</Button>
        </Block>
      )}

      {!isLoading && !error && tickets.length === 0 && (
        <Block className="!mt-16 flex flex-col items-center gap-3 text-center">
          {searching ? <SearchX size={40} aria-hidden="true" className="ink-muted" /> : <Inbox size={40} aria-hidden="true" className="ink-muted" />}
          <p className="ink-muted">
            {searching
              ? t('tickets.emptySearch', { query: debouncedSearch.trim() })
              : range !== 'all'
                ? t('work.emptyRange', { range: rangeLabel.toLowerCase() })
                : activeChip.params.state === 'dispatch'
                  ? t('tickets.emptyToAccept')
                  : t('tickets.empty')}
          </p>
          {searching ? (
            <Button inline tonal onClick={() => setSearch('')}>{t('work.clearSearch')}</Button>
          ) : range !== 'all' ? (
            <Button inline tonal onClick={() => setRange('all')}>{t('work.showAllTime')}</Button>
          ) : null}
        </Block>
      )}

      {!isLoading && tickets.length > 0 && (
        <List dividers className="!my-0">
          {tickets.map((ticket) => {
            if (canVerifySwipe(role, ticket)) {
              return (
                <VerifyRow
                  key={ticket.id}
                  ticket={ticket}
                  online={online}
                  onOpen={() => void navigate({ to: '/tickets/$id', params: { id: ticket.ticket_uid }, search: { as: role } })}
                  onSwipe={(side) => verify.swipe(ticket.ticket_uid, side === 'right' ? 'confirm' : 'void')}
                />
              );
            }
            const [statusClass, StatusIcon] = STATUS_STYLE[ticket.status] ?? ['st-new', CircleDot];
            const sla = slaInfo(ticket.sla_deadline, ticket.status, now);
            return (
              <ListItem
                key={ticket.id}
                link
                chevronMaterial={false}
                // Konsta types this as a tag name, but it renders any component.
                linkComponent={Link as unknown as string}
                linkProps={{ to: '/tickets/$id', params: { id: ticket.ticket_uid }, search: { as: role }, 'data-testid': 'ticket-card' }}
                title={<span className="line-clamp-2 whitespace-normal text-[17px] font-medium leading-snug">{ticket.title}</span>}
                subtitle={
                  placeLabel(ticket.location_desc) ? (
                    <span className="inline-flex items-center gap-1 whitespace-normal ink-muted">
                      <MapPin size={14} aria-hidden="true" />
                      {placeLabel(ticket.location_desc)}
                    </span>
                  ) : undefined
                }
                text={
                  <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className={`chip-status ${statusClass}`}>
                      <StatusIcon size={14} aria-hidden="true" />
                      {statusLabel(ticket.status, lang)}
                    </span>
                    {sla && (
                      <span className={`inline-flex items-center gap-1 text-sm ${sla.late ? 'ink-bad font-medium' : 'ink-muted'}`}>
                        <Clock size={14} aria-hidden="true" />
                        {t(sla.late ? 'sla.overdue' : 'sla.dueIn', { span: sla.span })}
                      </span>
                    )}
                    {role !== 'engineer' && (
                      <span className="text-sm ink-muted">{ticket.assigned_to ?? t('work.notAssigned')}</span>
                    )}
                    <span className="num ml-auto text-sm ink-muted">{ticket.ticket_uid}</span>
                  </span>
                }
              />
            );
          })}
        </List>
      )}

      <Toast
        opened={!!verify.toast}
        className="verify-toast"
        button={verify.toast === 'held' ? (
          <Button clear inline small data-testid="verify-undo" onClick={verify.undo}>{t('verify.undo')}</Button>
        ) : undefined}
      >
        <span role="status">
          {verify.toast === 'failed'
            ? t('verify.failed')
            : verify.lastAction === 'confirm' ? t('verify.confirmed') : t('verify.voided')}
        </span>
      </Toast>

      <Actions opened={rangeOpen} onBackdropClick={() => setRangeOpen(false)}>
        <ActionsGroup>
          <ActionsLabel>{t('work.rangeLabel')}</ActionsLabel>
          {TIME_RANGES.map((r) => (
            <ActionsButton key={r.id} bold={range === r.id} onClick={() => { setRange(r.id); setRangeOpen(false); }}>
              <span className="flex w-full items-center justify-between">
                {t(r.labelKey)}
                {range === r.id && <span className="text-sm text-primary">{t('work.selected')}</span>}
              </span>
            </ActionsButton>
          ))}
        </ActionsGroup>
      </Actions>
    </div>
  );
}

/**
 * Operator verify swipes: the row hides at once, the action is held 5 s for
 * Undo, then sent. Undo reverses every swipe still held. A failed send brings
 * the row back. Leaving the screen, or the app going to the background, sends
 * whatever is still held.
 */
function useVerifySwipes(onSent: () => void) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [held, setHeld] = useState(0);
  const [lastAction, setLastAction] = useState<VerifyAction>('confirm');
  const [failed, setFailed] = useState(false);
  const onSentRef = useRef(onSent);
  onSentRef.current = onSent;

  const show = (uids: string[], hide: boolean) =>
    setHidden((prev) => {
      const next = new Set(prev);
      for (const uid of uids) if (hide) next.add(uid); else next.delete(uid);
      return next;
    });

  const [pending] = useState(() =>
    createPendingVerify({
      send: verifyTicket,
      onChange: setHeld,
      onDone: () => onSentRef.current(),
      onError: (uid) => {
        show([uid], false);
        setFailed(true);
      },
    }),
  );

  useEffect(() => {
    const onHidden = () => { if (document.visibilityState === 'hidden') pending.flush(); };
    const onPageHide = () => pending.flush();
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onPageHide);
      pending.flush();
    };
  }, [pending]);

  useEffect(() => {
    if (!failed) return;
    const timer = window.setTimeout(() => setFailed(false), 4000);
    return () => window.clearTimeout(timer);
  }, [failed]);

  return {
    hidden,
    /** Undo is offered only while something is still held, so it can never race a send. */
    toast: held > 0 ? ('held' as const) : failed ? ('failed' as const) : null,
    lastAction,
    swipe(uid: string, action: VerifyAction) {
      show([uid], true);
      setLastAction(action);
      setFailed(false);
      pending.add(uid, action);
    },
    undo() {
      show(pending.undoAll(), false);
    },
  };
}
