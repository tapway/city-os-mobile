import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Bell, CheckCheck } from 'lucide-react';
import { Block, Button, List, ListItem } from 'konsta/react';
import {
  listNotifications, markAllRead, markRead,
  type NotificationItem, type NotificationPage,
} from '../lib/notifications-api';
import {
  currentSubscription, disableDeviceAlerts, enableDeviceAlerts, getPushConfig,
} from '../lib/push-api';
import { canEnable, pushState, PUSH_STATE_KEY, type PushEnv, type PushState } from '../lib/push-state';
import { formatDateTime } from '../i18n/format';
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
  const { t, lang } = useLang();
  // The header already polls; a second poller on this screen doubled the traffic.
  // Read receipts announce themselves so every mounted bell refreshes once.
  useUnreadAlerts(false);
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

  const open = async (item: NotificationItem) => {
    if (!item.read_at) {
      try {
        await markRead(item.id);
        setPage((p) => p && {
          ...p,
          items: p.items.map((i) => (i.id === item.id ? { ...i, read_at: new Date().toISOString() } : i)),
          unread_count: Math.max(0, p.unread_count - 1),
        });
        notifyAlertsChanged();
      } catch {
        // Opening the ticket matters more than the read receipt; the bell catches up later.
      }
    }
  };

  const readAll = async () => {
    try {
      await markAllRead();
      setPage((p) => p && { items: p.items.map((i) => ({ ...i, read_at: i.read_at ?? new Date().toISOString() })), unread_count: 0 });
      notifyAlertsChanged();
    } catch {
      setError(t('err.server'));
    }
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

  const unread = page?.unread_count ?? 0;
  const stateLabel = useMemo(() => (state ? t(PUSH_STATE_KEY[state]) : ''), [state, t]);

  const row = (item: NotificationItem) => {
    const langTitle = lang === 'ms' ? (item.title_bm || item.title_en) : (item.title_en || item.title_bm);
    const langBody = lang === 'ms' ? (item.body_bm || item.body_en) : (item.body_en || item.body_bm);
    const testId = item.read_at ? 'notification-item' : 'notification-item-unread';
    const title = (
      <div className="whitespace-normal font-normal">
        <div className="flex items-center gap-2">
          {!item.read_at && <span aria-hidden="true" data-testid="notification-unread-dot" className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />}
          <span className="font-semibold">{langTitle || item.kind}</span>
        </div>
        {langBody && <div className="mt-1 text-[15px] opacity-70">{langBody}</div>}
        <div className="mt-1 text-sm opacity-50">{formatDateTime(item.created_at, lang)}</div>
      </div>
    );
    return (
      <ListItem
        key={item.id}
        link
        chevron={false}
        innerClassName="!py-3"
        titleWrapClassName="!block"
        title={title}
        {...(item.ticket_uid
          ? {
              // Konsta types this as a tag name, but it renders any component.
              linkComponent: Link as unknown as string,
              linkProps: {
                to: '/tickets/$id',
                params: { id: item.ticket_uid },
                'data-testid': testId,
                'aria-label': t('alerts.openTicket', { uid: item.ticket_uid }),
                onClick: () => void open(item),
              },
            }
          : { linkComponent: 'button', linkProps: { type: 'button', 'data-testid': testId, onClick: () => void open(item) } })}
      />
    );
  };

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
        {unread > 0 && (
          <Button rounded tonal small inline data-testid="alerts-mark-all" onClick={() => void readAll()} className="!h-11 shrink-0 gap-1.5 !px-4">
            <CheckCheck size={16} aria-hidden="true" />
            {t('alerts.markAll')}
          </Button>
        )}
      </Block>

      {error && <Block strong inset><p role="alert" className="text-sm" style={{ color: 'var(--danger)' }}>{error}</p></Block>}
      {loading && !page && <Block><p className="text-sm opacity-60">{t('tickets.loading')}</p></Block>}
      {page && page.items.length === 0 && <Block><p className="text-sm opacity-60">{t('alerts.empty')}</p></Block>}

      {!!page?.items.length && <List strong inset>{page.items.map(row)}</List>}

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
