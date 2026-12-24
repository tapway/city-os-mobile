import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Clock, Eye, MapPin, Navigation, X } from 'lucide-react';
import { Block, Button } from 'konsta/react';
import { listTickets } from '../lib/help-api';
import { getAccessToken, getSessionUser } from '../lib/auth';
import { canCreateTickets } from '../lib/permissions';
import { INBOXES, inboxRoles, type InboxRole } from '../lib/work-inbox';
import { directionsHref, lastWorkRole, mapParams, pinTone, toneCounts, toPins, type Pin, type ToneCounts } from '../lib/map-pins';
import { slaInfo } from '../lib/sla-text';
import { placeLabel } from '../lib/ticket-text';
import { useGeolocation } from '../hooks/useGeolocation';
import { useLang } from '../i18n/react';
import { statusLabel } from '../i18n/labels';

const MapView = lazy(() => import('./map-view'));

/** Map tab: the current inbox's tickets with coordinates, plus where you are. */
export function MapPage() {
  const { t, lang } = useLang();
  const roles = getSessionUser()?.roles;
  const found = inboxRoles(roles);
  const inboxes: InboxRole[] = found.length ? found : [canCreateTickets(roles) ? 'operator' : 'supervisor'];
  const role = lastWorkRole(inboxes) ?? inboxes[0]!;

  const { data, isError, dataUpdatedAt } = useQuery({
    queryKey: ['tickets', 'map', role],
    queryFn: () => listTickets({ ...mapParams(role), limit: 200 }),
    enabled: !!getAccessToken(),
  });
  const geo = useGeolocation({ auto: true });
  const me = geo.lat !== null && geo.lng !== null ? { lat: geo.lat, lng: geo.lng } : null;

  const now = useMemo(() => new Date(dataUpdatedAt || Date.now()), [dataUpdatedAt]);
  const pins = useMemo(() => toPins(data?.items ?? [], now), [data, now]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const sel = pins.find((p) => p.ticket.id === selectedId) ?? null;
  const counts = useMemo(() => toneCounts(pins), [pins]);
  const [groupIds, setGroupIds] = useState<number[] | null>(null);
  const group = groupIds ? pins.filter((p) => groupIds.includes(p.ticket.id)) : null;
  const pick = useCallback((id: number | null) => {
    setGroupIds(null);
    setSelectedId(id);
  }, []);
  const showGroup = useCallback((ids: number[]) => {
    setSelectedId(null);
    setGroupIds(ids);
  }, []);

  const labelFor = useCallback(
    (p: Pin) => `${p.ticket.title}, ${statusLabel(p.ticket.status, lang)}${p.tone === 'bad' ? `, ${t('map.overdue')}` : ''}`,
    [lang, t],
  );
  const groupLabelFor = useCallback(
    (c: ToneCounts, total: number) => t('map.group', { count: total, overdue: c.bad }),
    [t],
  );

  return (
    <div className="flex h-full flex-col">
      <Block className="!my-3 shrink-0">
        <h1 className="m-0 text-2xl font-semibold leading-tight">{t('nav.map')}</h1>
        <div className="text-sm ink-muted" data-testid="map-count">
          {isError ? t('map.loadError') : t('map.count', { count: pins.length, inbox: t(INBOXES[role].labelKey) })}
        </div>
      </Block>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <Suspense fallback={<div className="skeleton absolute inset-0" aria-label={t('map.loading')} role="img" />}>
          <MapView pins={pins} me={me} selectedId={selectedId} onSelect={pick} onGroup={showGroup} labelFor={labelFor} groupLabelFor={groupLabelFor} meLabel={t('map.you')} />
        </Suspense>
        <div className="pointer-events-none absolute left-3 top-3 flex gap-2 text-xs">
          <span className="chip-status st-new" data-testid="map-legend-new">{t('map.legend.open')} <span className="num">{counts.new}</span></span>
          <span className="chip-status st-progress" data-testid="map-legend-progress">{statusLabel('IN_PROGRESS', lang)} <span className="num">{counts.progress}</span></span>
          <span className="chip-status st-bad" data-testid="map-legend-bad">{t('map.overdueLabel')} <span className="num">{counts.bad}</span></span>
        </div>
        {sel && <PinCard pin={sel} role={role} now={now} onClose={() => setSelectedId(null)} />}
        {group && <GroupCard pins={group} onPick={pick} onClose={() => setGroupIds(null)} />}
      </div>
    </div>
  );
}

/** Tickets at one spot that never split apart, however far you zoom. */
export function GroupCard({ pins, onPick, onClose }: { pins: Pin[]; onPick: (id: number) => void; onClose: () => void }) {
  const { t, lang } = useLang();
  return (
    <div className="map-card absolute inset-x-3 bottom-3 rounded-2xl py-2" role="dialog" aria-label={t('map.groupTitle')} data-testid="map-group-card">
      <div className="flex items-center justify-between gap-3 pl-4 pr-1">
        <h2 className="m-0 text-base font-semibold">
          {t('map.groupTitle')} <span className="num ink-muted">{pins.length}</span>
        </h2>
        <button type="button" onClick={onClose} aria-label={t('map.close')} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <ul className="m-0 max-h-[40vh] list-none overflow-y-auto p-0">
        {pins.map((p) => (
          <li key={p.ticket.id}>
            <button type="button" onClick={() => onPick(p.ticket.id)} className="select-option flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left" data-testid="map-group-item">
              <span className={`map-dot-key dot-${p.tone}`} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{p.ticket.title}</span>
              <span className="shrink-0 text-sm ink-muted">{statusLabel(p.ticket.status, lang)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PinCard({ pin, role, now, onClose }: { pin: Pin; role: InboxRole; now: Date; onClose: () => void }) {
  const { t, lang } = useLang();
  const tk = pin.ticket;
  const sla = slaInfo(tk.sla_deadline, tk.status, now);
  return (
    <div className="map-card absolute inset-x-3 bottom-3 rounded-2xl p-4" role="dialog" aria-label={tk.title} data-testid="map-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-medium leading-snug">{tk.title}</div>
          {placeLabel(tk.location_desc) && (
            <div className="mt-1 inline-flex items-center gap-1 text-sm ink-muted">
              <MapPin size={14} aria-hidden="true" />
              {placeLabel(tk.location_desc)}
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className={`chip-status st-${pinTone({ status: tk.status, sla_deadline: null }, now)}`}>{statusLabel(tk.status, lang)}</span>
            {sla && (
              <span className={`inline-flex items-center gap-1 text-sm ${sla.late ? 'ink-bad font-medium' : 'ink-muted'}`}>
                <Clock size={14} aria-hidden="true" />
                {t(sla.late ? 'sla.overdue' : 'sla.dueIn', { span: sla.span })}
              </span>
            )}
            <span className="num text-sm ink-muted">{tk.ticket_uid}</span>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label={t('map.close')} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="mt-3 flex gap-2">
        <Link to="/tickets/$id" params={{ id: tk.ticket_uid }} search={{ as: role }} className="flex-1" data-testid="map-open-ticket">
          <Button tonal rounded className="!h-11 gap-1" component="span">
            <Eye size={16} aria-hidden="true" />
            {t('map.openTicket')}
          </Button>
        </Link>
        <a href={directionsHref(pin.lat, pin.lng)} className="flex-1" data-testid="map-directions">
          <Button tonal rounded className="!h-11 gap-1" component="span">
            <Navigation size={16} aria-hidden="true" />
            {t('map.directions')}
          </Button>
        </a>
      </div>
    </div>
  );
}
