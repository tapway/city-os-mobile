import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Bell, CheckCheck } from 'lucide-react';
import { Block, Button } from 'konsta/react';
import {
  listNotifications, markAllRead, markRead,
  type NotificationItem, type NotificationPage,
} from '../lib/notifications-api';
import { alertSections } from '../lib/alert-kinds';
import { isRead, markRead as markReadHere, markUnread as markUnreadHere, unreadActionCount } from '../lib/alert-reads';
import { getSessionUser } from '../lib/auth';
import { AlertList } from './alert-list';
import {
  currentSubscription, disableDeviceAlerts, enableDeviceAlerts, getPushConfig,
} from '../lib/push-api';
import { canEnable, pushState, PUSH_STATE_KEY, type PushEnv, type PushState } from '../lib/push-state';
import { useLang } from '../i18n/react';
import { ALERTS_CHANGED, useUnreadAlerts, notifyAlertsChanged } from '../hooks/useUnreadAlerts';

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function deviceEnv(serverEnabled: boolean, subscribed: boolean): PushEnv {
  return {
    secure: window.isSecureContext,
    standalone:
      window.matchMedia?.('(display-mode: standalone)').matches === true ||
      (navigator as unknown as { standalone?: boolean }).standalone === true,
    hasPushManager: 'PushManager' in window && 'serviceWorker' in navigator,
    permission: typeof Notification === 'undefined' ? 'denied' : Notification.permission,
    subscribed,
    serverEnabled,
    ios: isIos(),
  };
}

export function NotificationsPage() {
  const { t } = useLang();
  const navigate = useNavigate();
  // The header already polls; a second poller on this screen doubled the traffic.
  // Read receipts announce themselves so every mounted bell refreshes once.
  useUnreadAlerts(false);
  const user = getSessionUser()?.username;
  // Bumped after a local read change so the list re-reads the store.
  const [, setReadVersion] = useState(0);
  const readChanged = () => { setReadVersion((v) => v + 1); notifyAlertsChanged(); };
  const [page, setPage] = useState<NotificationPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Device alerts
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [alertError, setAlertError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => {
      listNotifications({ limit: 50 })
        .then((p) => { if (alive) { setPage(p); setError(null); } })
        .catch(() => { if (alive) setError(t('err.server')); })
        .finally(() => { if (alive) setLoading(false); });
    };
    load();
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    // Pull to refresh and read receipts announce a change: show the server's list again.
    window.addEventListener(ALERTS_CHANGED, load);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(ALERTS_CHANGED, load);
    };
    // t is stable per language; re-running on language change is cheap and keeps the error text right.
  }, [t]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const cfg = await getPushConfig();
        if (alive) setState(pushState(deviceEnv(cfg.enabled, false)));
        const sub = await currentSubscription();
        if (alive) setState(pushState(deviceEnv(cfg.enabled, !!sub)));
      } catch {
        if (alive) setState(pushState(deviceEnv(false, false)));
      }
    })();
    return () => { alive = false; };
  }, []);

  // Read state is this officer's, kept on the phone (alert-reads.ts). City Help
  // is told too, so the web bell agrees for alerts addressed to this officer.
  const open = (item: NotificationItem) => {
    markReadHere(user, [item.id]);
    if (!item.read_at) markRead(item.id).catch(() => {});
    readChanged();
    if (item.ticket_uid) void navigate({ to: '/tickets/$id', params: { id: item.ticket_uid } });
  };

  // A swipe changes only this officer's read state on the phone.
  const swipe = (item: NotificationItem, side: 'left' | 'right') => {
    (side === 'left' ? markReadHere : markUnreadHere)(user, [item.id]);
    readChanged();
  };

  const readAll = () => {
    markReadHere(user, page?.items.map((i) => i.id) ?? []);
    markAllRead().catch(() => {});
    readChanged();
  };

  const toggleAlerts = async () => {
    setBusy(true);
    setAlertError(null);
    try {
      if (state === 'subscribed') {
        await disableDeviceAlerts();
        setState(pushState(deviceEnv(true, false)));
      } else {
        const result = await enableDeviceAlerts();
        setState(pushState(deviceEnv(result !== 'disabled', result === 'subscribed')));
      }
    } catch {
      setAlertError(t('alerts.err'));
    } finally {
      setBusy(false);
    }
  };

  const items = page?.items ?? [];
  const unread = unreadActionCount(user, items);
  const anyUnread = items.some((i) => !isRead(user, i));
  const sections = useMemo(() => alertSections(items, new Date()), [items]);
  const stateLabel = useMemo(() => (state ? t(PUSH_STATE_KEY[state]) : ''), [state, t]);

  return (
    <div className="pb-4" data-testid="notifications-page">
      <Block className="!mb-2 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="m-0 text-3xl font-bold leading-tight">{t('alerts.title')}</h1>
          {unread > 0 && (
            <div data-testid="alerts-unread" className="text-sm opacity-60">
              {t('alerts.unreadCount', { n: unread })}
            </div>
          )}
        </div>
        {anyUnread && (
          <Button rounded tonal small inline data-testid="alerts-mark-all" onClick={readAll} className="!h-11 shrink-0 gap-1.5 !px-4">
            <CheckCheck size={16} aria-hidden="true" />
            {t('alerts.markAll')}
          </Button>
        )}
      </Block>

      {error && <Block strong inset><p role="alert" className="text-sm" style={{ color: 'var(--danger)' }}>{error}</p></Block>}
      {loading && !page && <Block><p className="text-sm opacity-60">{t('tickets.loading')}</p></Block>}
      {page && page.items.length === 0 && <Block><p className="text-sm opacity-60">{t('alerts.empty')}</p></Block>}

      {items.length > 0 && <AlertList sections={sections} isRead={(i) => isRead(user, i)} onOpen={open} onSwipe={swipe} />}

      <Block strong inset aria-labelledby="device-alerts-title" component="section">
        <div className="flex items-center gap-2">
          <Bell size={16} aria-hidden="true" className="text-primary" />
          <strong id="device-alerts-title">{t('alerts.deviceTitle')}</strong>
        </div>
        <p className="mb-2 mt-1.5 text-sm opacity-60">{t('alerts.deviceHint')}</p>
        <p data-testid="alerts-state" className="mb-3 text-sm">{stateLabel}</p>
        {state && (canEnable(state) || state === 'subscribed') ? (
          <Button
            rounded
            large
            tonal={state === 'subscribed'}
            data-testid="alerts-toggle"
            disabled={busy}
            onClick={() => void toggleAlerts()}
          >
            {busy ? t('alerts.enabling') : state === 'subscribed' ? t('alerts.disable') : t('alerts.enable')}
          </Button>
        ) : null}
        {alertError && <p role="alert" className="mt-2 text-sm" style={{ color: 'var(--danger)' }}>{alertError}</p>}
      </Block>
    </div>
  );
}
