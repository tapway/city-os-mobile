import { createContext, useContext, useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Clock, MapPin } from 'lucide-react';
import { Block, BlockTitle, Button, List, ListButton, ListItem, Toggle } from 'konsta/react';
import { clockIn, clockOut, getAttendanceToday } from '../lib/help-api';
import { getAccessToken, getSessionUser } from '../lib/auth';
import { getTheme, setTheme } from '../lib/theme';
import { clearLock, enrolLock, lockCredential, lockSupported, lockUser, saveLock, setUnlocked } from '../lib/app-lock';
import { useGeolocation, formatFixAge } from '../hooks/useGeolocation';
import { useLang } from '../i18n/react';
import { formatTime } from '../i18n/format';
import { MsgError, msgOf, type Msg, type MessageKey } from '../i18n';
import { appInfo } from '../lib/app-info';
import { canCreateTickets } from '../lib/permissions';
import { EditNameSheet } from './edit-name';
import { EditPhoneSheet } from './edit-phone';
import { getPhone } from '../lib/account-api';

/** Sign out is owned by the root layout (it knows the pending-update count). */
type SignOut = { (everywhere?: boolean): Promise<void> };
export const SignOutContext = createContext<SignOut>(async () => undefined);

function AttendanceCard() {
  const { t, tm, lang } = useLang();
  const geo = useGeolocation({ auto: true });
  const [error, setError] = useState<Msg | null>(null);

  const todayQuery = useQuery({
    queryKey: ['attendance', 'today'],
    queryFn: getAttendanceToday,
    enabled: !!getAccessToken(),
  });

  const clockInMutation = useMutation({
    mutationFn: async () => {
      if (!geo.isFresh || typeof geo.lat !== 'number' || typeof geo.lng !== 'number') {
        throw new MsgError('att.err.gpsIn');
      }
      return clockIn(geo.lat, geo.lng);
    },
    onSuccess: () => {
      setError(null);
      todayQuery.refetch();
    },
    onError: (err: Error) => setError(msgOf(err)),
  });

  const clockOutMutation = useMutation({
    mutationFn: async () => {
      if (!geo.isFresh || typeof geo.lat !== 'number' || typeof geo.lng !== 'number') {
        throw new MsgError('att.err.gpsOut');
      }
      return clockOut(geo.lat, geo.lng);
    },
    onSuccess: () => {
      setError(null);
      todayQuery.refetch();
    },
    onError: (err: Error) => setError(msgOf(err)),
  });

  const status = todayQuery.data?.status;
  const isClockedIn = status === 'present' || status === 'late';
  const isClockedOut = Boolean(todayQuery.data?.clock_out);
  const shiftLabel = isClockedOut
    ? t('att.completed')
    : isClockedIn
      ? t('att.active')
      : status === 'not_clocked_in'
        ? t('att.notClockedIn')
        : status || '—';

  return (
    <>
      <BlockTitle>{t('profile.attendance')}</BlockTitle>
      <Block strong inset>
        <div className="mb-2 flex items-center gap-2">
          <MapPin size={16} aria-hidden="true" className={geo.isFresh ? 'text-primary' : 'opacity-50'} />
          <span className="font-semibold">{t('att.gpsPosition')}</span>
        </div>
        <p className="mb-3 text-sm opacity-60">
          {geo.fix
            ? `${geo.fix.lat.toFixed(6)}, ${geo.fix.lng.toFixed(6)}${geo.accuracy ? ` (±${Math.round(geo.accuracy)} m)` : ''} · ${formatFixAge(geo.ageMs)}`
            : t('att.noGps')}
        </p>
        <Button rounded tonal onClick={() => geo.getPosition()} disabled={geo.loading} className="!h-11">
          {geo.loading ? t('detail.gpsLocating') : t('detail.gpsGet')}
        </Button>
        {geo.error && <p role="alert" className="mt-2 text-sm" style={{ color: 'var(--danger)' }}>{tm(geo.error)}</p>}

        <div className="mb-2 mt-5 flex items-center justify-between">
          <span className="font-semibold">{t('att.shift')}</span>
          <span className="text-sm font-semibold text-primary">{shiftLabel}</span>
        </div>

        {todayQuery.error && (
          <p role="alert" className="mb-2 text-sm" style={{ color: 'var(--danger)' }}>
            {t('att.loadError', { message: (todayQuery.error as Error).message })}
          </p>
        )}

        {todayQuery.data && !todayQuery.isLoading && (
          <div className="mb-3 text-sm opacity-60">
            {todayQuery.data.clock_in && <p>{t('att.clockInAt', { time: formatTime(todayQuery.data.clock_in, lang) })}</p>}
            {todayQuery.data.clock_out && <p>{t('att.clockOutAt', { time: formatTime(todayQuery.data.clock_out, lang) })}</p>}
          </div>
        )}

        {error && <p role="alert" className="mb-2 text-sm" style={{ color: 'var(--danger)' }}>{tm(error)}</p>}

        {!isClockedIn && !todayQuery.isLoading && (
          <Button
            rounded
            large
            onClick={() => clockInMutation.mutate()}
            disabled={!geo.isFresh || clockInMutation.isPending}
            className="gap-2 disabled:!bg-black/10 disabled:!text-[var(--ink-dim)] dark:disabled:!bg-white/20 dark:disabled:!text-white/80"
          >
            <Clock size={16} aria-hidden="true" />
            {clockInMutation.isPending ? t('att.clockingIn') : t('att.clockIn')}
          </Button>
        )}
        {isClockedIn && !isClockedOut && !todayQuery.isLoading && (
          <Button
            rounded
            large
            tonal
            onClick={() => clockOutMutation.mutate()}
            disabled={!geo.isFresh || clockOutMutation.isPending}
            className="gap-2 disabled:!bg-black/10 disabled:!text-[var(--ink-dim)] dark:disabled:!bg-white/20 dark:disabled:!text-white/80"
          >
            <Clock size={16} aria-hidden="true" />
            {clockOutMutation.isPending ? t('att.clockingOut') : t('att.clockOut')}
          </Button>
        )}
      </Block>
    </>
  );
}

/**
 * Job roles in plain words. Permissions (`help:tickets:read`, anything with a
 * colon) and built-in realm roles are not shown: officers on DBKL carry 20 of them.
 */
function roleNames(roles: string[] = []): string {
  return roles
    .filter((r) => !r.includes(':') && !/^(offline_access|uma_authorization|default-roles-)/.test(r))
    .map((r) => r.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()))
    .join(', ');
}

export function ProfilePage() {
  const { t, lang, setLang } = useLang();
  const navigate = useNavigate();
  const signOut = useContext(SignOutContext);
  const [user, setUser] = useState(getSessionUser);
  const [editingName, setEditingName] = useState(false);
  const [editingPhone, setEditingPhone] = useState(false);
  // 403 until the realm declares the number (city-guard#101): the row then shows a dash.
  const phone = useQuery({ queryKey: ['account', 'phone'], queryFn: getPhone, enabled: !!getAccessToken(), retry: false });
  const [everywhereError, setEverywhereError] = useState(false);
  const signOutAll = async () => {
    if (!window.confirm(t('profile.signOutAllConfirm'))) return;
    setEverywhereError(false);
    await signOut(true).catch(() => setEverywhereError(true));
  };
  const [dark, setDark] = useState(() => getTheme() === 'dark');
  const lockId = lockUser(user);
  const [lockOn, setLockOn] = useState(() => !!lockCredential(lockId));
  const [lockAvailable, setLockAvailable] = useState(false);
  const [lockBusy, setLockBusy] = useState(false);
  const [lockError, setLockError] = useState(false);
  useEffect(() => {
    void lockSupported().then(setLockAvailable);
  }, []);

  const info = appInfo();
  const [checking, setChecking] = useState(false);
  // Fetch the newest service worker; it skips waiting, so reload once it takes over (or after 5 s).
  // ponytail: fixed 5 s cap, not progress-based; enough for a phone on 4G.
  const checkForUpdate = async () => {
    setChecking(true);
    const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
    const takenOver = new Promise((resolve) => navigator.serviceWorker?.addEventListener('controllerchange', resolve, { once: true }));
    await reg?.update().catch(() => undefined);
    await Promise.race([takenOver, new Promise((resolve) => setTimeout(resolve, reg?.installing ? 5000 : 500))]);
    window.location.reload();
  };

  const toggleLock = async () => {
    if (!lockId) return;
    setLockError(false);
    if (lockOn) {
      clearLock();
      setLockOn(false);
      return;
    }
    setLockBusy(true);
    try {
      saveLock(lockId, await enrolLock(lockId, user?.name || lockId));
      setUnlocked(true); // just checked: do not lock this session straight away
      setLockOn(true);
    } catch {
      setLockError(true);
    } finally {
      setLockBusy(false);
    }
  };

  useEffect(() => {
    if (!getAccessToken()) {
      navigate({ to: '/login' });
    }
  }, [navigate]);

  const name = user?.name || user?.username || t('profile.title');
  const initials = name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const roles = roleNames(user?.roles);

  return (
    <div className="pb-4">
      <Block strong inset className="flex items-center gap-4">
        <div
          aria-hidden="true"
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary text-2xl font-bold text-white"
        >
          {initials}
        </div>
        <div className="min-w-0">
          <h1 className="m-0 truncate text-2xl font-bold leading-tight">{name}</h1>
          {!!roles && <div className="text-sm" style={{ color: 'var(--ink-dim)' }}>{roles}</div>}
        </div>
      </Block>

      <BlockTitle>{t('profile.account')}</BlockTitle>
      <List strong inset>
        <ListItem
          link
          innerClassName="!min-h-11"
          title={t('profile.fullName')}
          after={<span className="max-w-[55vw] truncate">{user?.name || '—'}</span>}
          onClick={() => setEditingName(true)}
        />
        <ListItem
          link
          innerClassName="!min-h-11"
          title={t('profile.phone')}
          after={<span className="max-w-[55vw] truncate">{phone.data?.phoneNumber || '—'}</span>}
          onClick={() => setEditingPhone(true)}
        />
      </List>
      <EditNameSheet opened={editingName} onClose={() => setEditingName(false)} onSaved={(u) => u && setUser({ ...u })} />
      <EditPhoneSheet opened={editingPhone} onClose={() => setEditingPhone(false)} />

      <AttendanceCard />

      <BlockTitle>{t('profile.settings')}</BlockTitle>
      <List strong inset>
        <ListItem
          label
          innerClassName="!min-h-11"
          title={<span lang="ms">{t('profile.language')}</span>}
          after={
            <Toggle
              component="div"
              checked={lang === 'ms'}
              onChange={() => setLang(lang === 'ms' ? 'en' : 'ms')}
              aria-label={t('lang.label')}
            />
          }
        />
        <ListItem
          label
          innerClassName="!min-h-11"
          title={t('profile.darkMode')}
          after={
            <Toggle
              component="div"
              checked={dark}
              onChange={() => {
                setTheme(dark ? 'light' : 'dark');
                setDark(!dark);
              }}
            />
          }
        />
        <ListItem
          label={lockAvailable}
          innerClassName="!min-h-11"
          title={
            <div className="min-w-0 flex-1 font-normal">
              <div>{t('profile.appLock')}</div>
              <div className="whitespace-normal text-sm opacity-60">
                {lockAvailable ? t('profile.appLockHint') : t('profile.appLockNotAvailable')}
              </div>
            </div>
          }
          titleWrapClassName="!items-center gap-3"
          after={
            lockAvailable && (
              <Toggle component="div" checked={lockOn} disabled={lockBusy} onChange={() => void toggleLock()} />
            )
          }
        />
      </List>
      {lockError && <p role="alert" className="mx-4 text-sm" style={{ color: 'var(--danger)' }}>{t('profile.appLockFailed')}</p>}

      <BlockTitle>{t('profile.help')}</BlockTitle>
      <List strong inset>
        {canCreateTickets(user?.roles) && (
          <ListItem
            link
            innerClassName="!min-h-11"
            title={t('profile.reportProblem')}
            onClick={() => navigate({ to: '/create-ticket', search: { problem: '1' } as never })}
          />
        )}
        {[
          [info.email, 'profile.emailSupport'],
          [info.phone, 'profile.callSupport'],
          [info.whatsapp, 'profile.whatsappSupport'],
        ].map(([c, key]) =>
          c && typeof c === 'object' ? (
            <ListItem key={key as string} link href={c.href} target="_blank" innerClassName="!min-h-11" title={t(key as MessageKey)} after={c.label} />
          ) : null,
        )}
        {!info.email && !info.phone && !info.whatsapp && !canCreateTickets(user?.roles) && (
          <ListItem innerClassName="!min-h-11" title={t('profile.noHelpYet')} />
        )}
      </List>

      <BlockTitle>{t('profile.about')}</BlockTitle>
      <List strong inset>
        <ListItem innerClassName="!min-h-11" title={t('profile.version')} after={__APP_VERSION__} />
        {info.council && <ListItem innerClassName="!min-h-11" title={t('profile.council')} after={info.council} />}
        <ListItem innerClassName="!min-h-11" title={t('profile.server')} after={window.location.host} />
        {info.terms && <ListItem link href={info.terms} target="_blank" innerClassName="!min-h-11" title={t('profile.terms')} />}
        {info.privacy && <ListItem link href={info.privacy} target="_blank" innerClassName="!min-h-11" title={t('profile.privacy')} />}
        <ListButton onClick={() => void checkForUpdate()} disabled={checking}>
          {checking ? t('profile.checking') : t('profile.checkUpdate')}
        </ListButton>
      </List>

      <List strong inset>
        <ListButton
          onClick={() => void signOut()}
          colors={{ textIos: 'text-[var(--danger)]', bgIos: 'active:bg-red-500/15', textMaterial: 'text-[var(--danger)]', bgMaterial: 'active:bg-red-500/15' }}
        >
          {t('app.signOut')}
        </ListButton>
        <ListButton onClick={() => void signOutAll()} colors={{ textIos: 'text-[var(--danger)]', bgIos: 'active:bg-red-500/15', textMaterial: 'text-[var(--danger)]', bgMaterial: 'active:bg-red-500/15' }}>
          {t('profile.signOutAll')}
        </ListButton>
      </List>
      {everywhereError && <p role="alert" className="mx-4 text-sm" style={{ color: 'var(--danger)' }}>{t('profile.signOutAllFailed')}</p>}
    </div>
  );
}
