import { useEffect, useRef, useState, type UIEvent } from 'react';
import { Outlet, Link, useLocation, useNavigate } from '@tanstack/react-router';
import { Tabbar, TabbarLink } from 'konsta/react';
import { useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Map as MapIcon, Bell, User, Plus, RefreshCw } from 'lucide-react';
import { logout, getSessionUser } from '../lib/auth';
import { signOutEverywhere } from '../lib/account-api';
import { canCreateTickets } from '../lib/permissions';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useOfflineSync } from '../hooks/useOfflineSync';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { PULL_THRESHOLD } from '../lib/pull-to-refresh';
import { dockHidden, DOCK_STEP } from '../lib/dock-scroll';
import { authNotice, syncNotice, otherUserNotice, photoDroppedNotice, lockedNotice, logoutWarning } from '../lib/offline-queue';
import { useLang } from '../i18n/react';
import { AppHeader } from './app-header';
import { SignOutContext } from './profile';
import { LockScreen } from './lock-screen';
import { isUnlocked, lockCredential, lockOnReturn, lockUser, setUnlocked } from '../lib/app-lock';
import { useUnreadAlerts } from '../hooks/useUnreadAlerts';
import { usePushLifecycle } from '../hooks/usePushLifecycle';
import { disableDeviceAlerts } from '../lib/push-api';

export function RootLayout() {
  const { t, tm } = useLang();
  const location = useLocation();
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const { pending, syncing, lastResult, flush } = useOfflineSync();
  const droppedNotice = syncNotice(lastResult);
  const signInNotice = authNotice(lastResult);
  const heldNotice = otherUserNotice(lastResult);
  const photoNotice = photoDroppedNotice(lastResult);
  const lockNotice = lockedNotice(lastResult);
  const showCreate = canCreateTickets(getSessionUser()?.roles);
  usePushLifecycle();
  const { unread } = useUnreadAlerts(location.pathname !== '/login');

  const signOut = async (everywhere = false) => {
    // Pending updates stay on the device, held until their author signs in again.
    const warning = logoutWarning(pending);
    if (warning && !window.confirm(tm(warning))) return;
    // Ends the other devices' sessions first: if Keycloak refuses, this phone stays signed in
    // and the caller shows why. The access token still works for the alerts call below.
    if (everywhere) await signOutEverywhere();
    // A shared handset must stop receiving the departing officer's alerts before
    // the session is cleared (the unsubscribe call needs the access token).
    await Promise.race([
      disableDeviceAlerts(),
      // A shared handset must not stay signed in because the network stalled:
      // the local subscription is already gone, so log out after a short wait.
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]).catch(() => undefined);
    await logout();
  };
  const isLogin = location.pathname === '/login';
  const mainRef = useRef<HTMLElement>(null);
  const queryClient = useQueryClient();
  // Reloads what is on screen: the open ticket and its activity, or the ticket list.
  const [hideDock, setHideDock] = useState(false);
  const lastY = useRef(0);
  const onScroll = (e: UIEvent<HTMLElement>) => {
    const y = e.currentTarget.scrollTop;
    setHideDock((hidden) => dockHidden(lastY.current, y, hidden));
    if (Math.abs(y - lastY.current) >= DOCK_STEP) lastY.current = y;
  };
  useEffect(() => {
    setHideDock(false);
    lastY.current = 0;
  }, [location.pathname]);
  const pull = usePullToRefresh(mainRef, () => queryClient.invalidateQueries({ refetchType: 'active' }));
  const isActive = (path: string) =>
    path === '/tickets'
      ? location.pathname === '/' || location.pathname.startsWith('/tickets')
      : location.pathname.startsWith(path);

  // App Lock: locked on a cold start and after LOCK_AFTER_MS hidden.
  const lockCred = lockCredential(lockUser(getSessionUser()));
  const [, rerender] = useState(0);
  const hiddenAt = useRef<number | null>(null);
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now();
      else if (lockOnReturn(hiddenAt.current, Date.now())) {
        setUnlocked(false);
        rerender((n) => n + 1);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);
  const locked = !isLogin && !!lockCred && !isUnlocked();

  return (
    <>
    {locked && (
      <LockScreen
        cred={lockCred}
        onUnlocked={() => {
          setUnlocked(true);
          rerender((n) => n + 1);
        }}
        onSignOut={() => void signOut()}
      />
    )}
    {/* Hidden, not unmounted, so pull to refresh keeps its element. */}
    <div className="app-shell" style={{ background: 'var(--bg-deep)', display: locked ? 'none' : undefined }}>
      {!isLogin && <AppHeader />}
      <main className={isLogin ? 'app-content' : 'app-content has-dock'} ref={mainRef} onScroll={isLogin ? undefined : onScroll}>
        {(pull.distance > 0 || pull.refreshing) && (
          <div
            aria-hidden="true"
            data-testid="pull-indicator"
            style={{ display: 'flex', justifyContent: 'center', height: pull.refreshing ? 36 : pull.distance, overflow: 'hidden', color: 'var(--cyan)', opacity: pull.refreshing ? 1 : Math.min(1, pull.distance / PULL_THRESHOLD) }}
          >
            <RefreshCw size={18} className={pull.refreshing ? 'animate-spin' : undefined} style={{ alignSelf: 'center' }} />
          </div>
        )}
        {!isLogin && signInNotice && (
          <div
            role="alert"
            style={{
              padding: '8px 16px', background: 'rgba(239,68,68,0.12)', borderBottom: '1px solid var(--border)',
              fontSize: 12, color: 'var(--danger)', display: 'flex', gap: 8, alignItems: 'center',
            }}
          >
            <span style={{ flex: 1 }}>{tm(signInNotice)}</span>
            <Link to="/login" style={{ color: 'var(--cyan)' }}>
              {t('offline.signInLink')}
            </Link>
          </div>
        )}
        {!isLogin && heldNotice && (
          <div
            role="status"
            style={{ padding: '8px 16px', borderBottom: '1px solid var(--border)', fontSize: 12, color: 'var(--ink-dim)' }}
          >
            {tm(heldNotice)}
          </div>
        )}
        {!isLogin && photoNotice && (
          <div
            role="alert"
            style={{
              padding: '8px 16px', background: 'rgba(239,68,68,0.12)', borderBottom: '1px solid var(--border)',
              fontSize: 12, color: 'var(--danger)',
            }}
          >
            {tm(photoNotice)}
          </div>
        )}
        {!isLogin && lockNotice && (
          <div
            role="status"
            data-testid="queue-locked-notice"
            style={{
              padding: '8px 16px', background: 'rgba(245,158,11,0.12)', borderBottom: '1px solid var(--border)',
              fontSize: 12, color: 'var(--ink)',
            }}
          >
            {tm(lockNotice)}
          </div>
        )}
        {!isLogin && droppedNotice && (
          <div
            role="alert"
            style={{
              padding: '8px 16px', background: 'rgba(239,68,68,0.12)', borderBottom: '1px solid var(--border)',
              fontSize: 12, color: 'var(--danger)',
            }}
          >
            {tm(droppedNotice)}
          </div>
        )}
        {!isLogin && (!online || pending > 0) && (
          <div
            role="status"
            aria-live="polite"
            style={{
              padding: '8px 16px',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
              background: online ? 'rgba(61,232,255,0.08)' : 'rgba(239,68,68,0.12)',
              borderBottom: '1px solid var(--border)',
              fontSize: 13,
              color: online ? 'var(--cyan)' : 'var(--danger)',
            }}
          >
            <span>
              {online
                ? syncing
                  ? t('offline.syncing', { pending })
                  : t('offline.waiting', { pending })
                : t('offline.banner')}
            </span>
            {online && pending > 0 && (
              <button
                type="button"
                data-testid="queue-send-now"
                onClick={() => void flush()}
                disabled={syncing}
                style={{
                  padding: '4px 10px', background: 'transparent', border: '1px solid var(--cyan)',
                  borderRadius: 999, color: 'var(--cyan)', cursor: 'pointer', minHeight: 44,
                  fontSize: 13,
                }}
              >
                {t('offline.sendNow')}
              </button>
            )}
          </div>
        )}
        <SignOutContext.Provider value={signOut}>
          <Outlet />
        </SignOutContext.Provider>
      </main>
      {!isLogin && (
        <Tabbar labels icons className={`dock !absolute bottom-0 left-0 z-10 ${hideDock ? 'dock-hidden' : ''}`} aria-label={t('nav.aria')}>
          <TabbarLink
            active={isActive('/tickets')}
            onClick={() => navigate({ to: '/tickets' })}
            icon={<ClipboardList size={24} aria-hidden="true" />}
            label={t('nav.tickets')}
            aria-current={isActive('/tickets') ? 'page' : undefined}
          />
          <TabbarLink
            active={isActive('/map')}
            onClick={() => navigate({ to: '/map' })}
            icon={<MapIcon size={24} aria-hidden="true" />}
            label={t('nav.map')}
            aria-current={isActive('/map') ? 'page' : undefined}
          />
          {showCreate && (
            <div className="flex flex-1 items-center justify-center">
              <button
                type="button"
                className="dock-plus"
                onClick={() => navigate({ to: '/create-ticket' })}
                aria-label={t('nav.reportProblem')}
                aria-current={isActive('/create-ticket') ? 'page' : undefined}
                data-testid="dock-plus"
              >
                <Plus size={28} aria-hidden="true" />
              </button>
            </div>
          )}
          <TabbarLink
            active={isActive('/notifications')}
            onClick={() => navigate({ to: '/notifications' })}
            icon={
              <span className="relative inline-flex">
                <Bell size={24} aria-hidden="true" />
                {unread > 0 && (
                  <span
                    data-testid="alerts-bell-count"
                    aria-hidden="true"
                    className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-xs font-bold text-white"
                  >
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </span>
            }
            label={t('nav.notifications')}
            aria-label={unread > 0 ? `${t('nav.notifications')} — ${t('alerts.unreadCount', { n: unread })}` : t('nav.notifications')}
            aria-current={isActive('/notifications') ? 'page' : undefined}
            data-testid="alerts-bell"
          />
          <TabbarLink
            active={isActive('/profile')}
            onClick={() => navigate({ to: '/profile' })}
            icon={<User size={24} aria-hidden="true" />}
            label={t('nav.profile')}
            aria-current={isActive('/profile') ? 'page' : undefined}
          />
        </Tabbar>
      )}
    </div>
    </>
  );
}