import { createContext, useContext, useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Clock, MapPin } from 'lucide-react';
import { Block, BlockTitle, Button, List, ListItem, Toggle } from 'konsta/react';
import { clockIn, clockOut, getAttendanceToday } from '../lib/help-api';
import { getAccessToken, getSessionUser } from '../lib/auth';
import { getTheme, setTheme } from '../lib/theme';
import { useGeolocation, formatFixAge } from '../hooks/useGeolocation';
import { useLang } from '../i18n/react';
import { formatTime } from '../i18n/format';
import { MsgError, msgOf, type Msg } from '../i18n';

/** Sign out is owned by the root layout (it knows the pending-update count). */
export const SignOutContext = createContext<() => void>(() => undefined);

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
            className="gap-2"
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
            className="gap-2"
          >
            <Clock size={16} aria-hidden="true" />
            {clockOutMutation.isPending ? t('att.clockingOut') : t('att.clockOut')}
          </Button>
        )}
      </Block>
    </>
  );
}

export function ProfilePage() {
  const { t, lang, setLang } = useLang();
  const navigate = useNavigate();
  const signOut = useContext(SignOutContext);
  const user = getSessionUser();
  const [dark, setDark] = useState(() => getTheme() === 'dark');

  useEffect(() => {
    if (!getAccessToken()) {
      navigate({ to: '/login' });
    }
  }, [navigate]);

  return (
    <div className="pb-4">
      <Block className="!mb-2">
        <h1 className="m-0 text-3xl font-bold leading-tight">{user?.name || user?.username || t('profile.title')}</h1>
        {!!user?.roles.length && <div className="text-sm opacity-60">{user.roles.join(', ')}</div>}
      </Block>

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
      </List>

      <Block>
        <Button rounded large tonal onClick={signOut} className="!h-11">
          {t('app.signOut')}
        </Button>
      </Block>
    </div>
  );
}
