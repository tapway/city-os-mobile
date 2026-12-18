import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { RefreshCw, MapPin } from 'lucide-react';
import { Block, Button, List, ListItem, ListInput } from 'konsta/react';
import { listTickets, MAX_QUERY_LENGTH, clampChars, type TicketListItem } from '../lib/help-api';
import { getAccessToken, getSessionUser } from '../lib/auth';
import { TICKET_FILTERS as FILTERS, resolveDefaultView, filterTestId, type DefaultView } from '../lib/ticket-filters';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { formatDateTime } from '../i18n/format';
import { useLang } from '../i18n/react';
import { statusLabel } from '../i18n/labels';

const STATUS_CLASS: Record<string, string> = {
  default: 'bg-primary/15 text-primary',
  OPEN: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  IN_PROGRESS: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  RESOLVED: 'bg-green-500/15 text-green-700 dark:text-green-400',
};

export function TicketsPage() {
  const { t, lang } = useLang();
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const [search, setSearch] = useState('');
  // null = the user has not chosen: Mine for handling staff, All for others.
  const [chosenFilter, setChosenFilter] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const roles = getSessionUser()?.roles;
  const isEngineer = !!roles?.includes('handling_staff');
  const toAcceptFilter = FILTERS.find((f) => f.id === 'to_accept')!;
  // The first settled probe answer decides the default and is kept (see resolveDefaultView).
  const latchedRef = useRef<DefaultView | null>(null);

  // Probe for the engineer's default view. Same query key as the To accept chip
  // (empty search), so choosing the chip afterwards reuses the cached answer.
  const probe = useQuery({
    queryKey: ['tickets', '', toAcceptFilter.id],
    queryFn: () => listTickets({ state: toAcceptFilter.state, limit: 50 }),
    enabled: !!getAccessToken() && isEngineer && chosenFilter === null && latchedRef.current === null,
    retry: false,
  });
  // Settled = answered, failed, or paused offline (no answer is coming): then Mine.
  const settled = probe.isSuccess || probe.isError || probe.fetchStatus === 'paused';
  const resolved = resolveDefaultView(latchedRef.current, roles, { settled, count: probe.data?.total ?? null });
  latchedRef.current = resolved.latched;
  const probing = chosenFilter === null && resolved.probing;
  const activeId = chosenFilter ?? resolved.view;
  const activeFilter = FILTERS.find((f) => f.id === activeId) ?? FILTERS[0]!;
  const chipRowRef = useRef<HTMLDivElement>(null);
  // The row scrolls sideways; keep the chosen chip visible (a default like
  // "In progress" may start off-screen on a narrow phone).
  useEffect(() => {
    chipRowRef.current
      ?.querySelector<HTMLElement>('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeFilter.id]);

  useEffect(() => {
    if (!getAccessToken()) {
      navigate({ to: '/login' });
    }
  }, [navigate]);

  const { data, isLoading: listLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['tickets', debouncedSearch, activeFilter.id],
    queryFn: () =>
      listTickets({
        q: debouncedSearch,
        status: activeFilter.statuses,
        assignee: activeFilter.assignee,
        state: activeFilter.state,
        limit: 50,
      }),
    enabled: !!getAccessToken() && !probing,
  });

  const isLoading = listLoading || probing;
  const tickets = data?.items ?? [];
  const total = data?.total ?? 0;
  const searching = debouncedSearch.trim().length > 0;

  return (
    <div className="pb-4">
      <Block className="!mb-2 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="m-0 text-3xl font-bold leading-tight">{t('tickets.title')}</h1>
          <div className="text-sm opacity-60">
            {isLoading ? t('tickets.loading') : t('tickets.count', { shown: tickets.length, total })}
          </div>
        </div>
        <Button
          rounded
          tonal
          small
          onClick={() => refetch()}
          disabled={isFetching}
          aria-label={t('tickets.refreshAria')}
          className="!w-auto shrink-0 !h-11 gap-1.5 px-4"
        >
          <RefreshCw size={14} aria-hidden="true" className={isFetching ? 'animate-spin' : undefined} />
          {isFetching ? t('tickets.loading') : t('tickets.refresh')}
        </Button>
      </Block>

      {!online && (
        <Block strong inset role="status" className="!my-3">
          <p className="text-sm" style={{ color: 'var(--danger)' }}>{t('offline.listNotice')}</p>
        </Block>
      )}

      {/* Search */}
      <List strong inset className="!my-3">
        <ListInput
          type="search"
          inputId="ticket-search"
          label={t('tickets.searchLabel')}
          value={search}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setSearch(clampChars(e.target.value, MAX_QUERY_LENGTH))}
          maxLength={MAX_QUERY_LENGTH}
          placeholder={t('tickets.searchPlaceholder')}
          autoComplete="off"
          clearButton={!!search}
          onClear={() => setSearch('')}
        />
      </List>

      {/* Status filters */}
      <div role="group" aria-label={t('tickets.filterAria')} className="chip-row" ref={chipRowRef}>
        {FILTERS.map((f) => {
          const on = f.id === activeFilter.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setChosenFilter(f.id)}
              data-testid={filterTestId(f)}
              aria-pressed={on}
              className={`shrink-0 min-h-11 rounded-full px-4 text-[15px] font-semibold ${on ? 'bg-primary text-white' : 'bg-primary/10 text-primary'}`}
            >
              {t(f.labelKey)}
            </button>
          );
        })}
      </div>

      {isLoading && (
        <div>
          {[1, 2, 3].map((i) => (
            <List key={i} strong inset className="!my-3 opacity-40">
              <ListItem title={t('tickets.loading')} innerClassName="!py-6" />
            </List>
          ))}
        </div>
      )}

      {error && !isLoading && (
        <Block strong inset>
          <p role="alert" className="mb-3 text-sm" style={{ color: 'var(--danger)' }}>
            {t('tickets.loadError', { message: (error as Error).message })}
          </p>
          <Button rounded large onClick={() => refetch()}>{t('tickets.retry')}</Button>
        </Block>
      )}

      {!isLoading && !error && tickets.length === 0 && (
        <Block className="text-center !mt-16">
          <div className="text-4xl opacity-30" aria-hidden="true">📋</div>
          <p className="opacity-60">
            {searching
              ? t('tickets.emptySearch', { query: debouncedSearch.trim() })
              : activeFilter.state
                ? t('tickets.emptyToAccept')
                : activeFilter.assignee
                ? t('tickets.emptyMine')
                : activeFilter.statuses
                ? t('tickets.emptyFilter', { status: t(activeFilter.labelKey).toLowerCase() })
                : t('tickets.empty')}
          </p>
        </Block>
      )}

      {!isLoading && tickets.length > 0 &&
        tickets.map((ticket: TicketListItem) => (
          <List key={ticket.id} strong inset className="!my-3">
            <ListItem
              link
              chevron={false}
              linkComponent={Link}
              linkProps={{ to: '/tickets/$id', params: { id: ticket.ticket_uid }, 'data-testid': 'ticket-card' }}
              innerClassName="!py-3.5"
              titleWrapClassName="!block"
              title={
                <div className="whitespace-normal font-normal">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center rounded-full px-3 py-1 text-[13px] leading-none font-semibold ${STATUS_CLASS[ticket.status] ?? STATUS_CLASS.default}`}>
                      {statusLabel(ticket.status, lang)}
                    </span>
                    {ticket.created_at && <span className="text-sm opacity-60">{formatDateTime(ticket.created_at, lang)}</span>}
                  </div>
                  <div className="mt-2.5 text-xl font-semibold leading-tight">{ticket.title}</div>
                  {ticket.location_desc && (
                    <div className="mt-1 inline-flex items-center gap-1 text-[15px] opacity-70">
                      <MapPin size={13} aria-hidden="true" />
                      {ticket.location_desc}
                    </div>
                  )}
                  <div className="mt-3 text-sm opacity-50">{ticket.ticket_uid}</div>
                </div>
              }
            />
          </List>
        ))}
    </div>
  );
}
