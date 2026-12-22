import { useEffect, useState } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Block, Button } from 'konsta/react';
import { bootstrapSession, loginRedirect, markSignedIn } from '../lib/auth';
import { fetchAuthMode, type AuthMode } from '../lib/password-login';
import { PasswordLoginForm } from './password-login-form';
import { LanguageToggle } from '../i18n/LanguageToggle';
import { useLang } from '../i18n/react';

export function LoginPage() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { returnTo?: string };
  const [mode, setMode] = useState<AuthMode | null>(null);

  useEffect(() => {
    let active = true;
    // A valid refresh cookie means the user is already signed in — go straight
    // to where they were headed rather than showing the button again.
    bootstrapSession().then((ok) => {
      if (!active) return;
      if (ok) {
        // The guard cached "signed out" before this check refreshed the session
        // from the cookie; without this the next guarded route bounces back here.
        markSignedIn(true);
        navigate({ to: (search.returnTo as never) || '/tickets' });
        return;
      }
      // Only now is it worth asking which sign-in to offer.
      fetchAuthMode().then((m) => {
        if (active) setMode(m);
      });
    });
    return () => {
      active = false;
    };
  }, [navigate, search.returnTo]);

  // Same routing as a returning session: bootstrapSession() reads the identity
  // the BFF just stored, then we go where the user was headed.
  const afterPasswordLogin = () => {
    // requireAuth cached "signed out" before the form was submitted; replace it
    // or the guard bounces straight back here.
    markSignedIn(true);
    void bootstrapSession().then(() => navigate({ to: (search.returnTo as never) || '/tickets' }));
  };

  return <LoginBody mode={mode} onPkce={loginRedirect} onPasswordSuccess={afterPasswordLogin} />;
}

export function LoginBody({
  mode,
  onPkce,
  onPasswordSuccess,
}: {
  /** null while the session / config check is still running. */
  mode: AuthMode | null;
  onPkce: () => void;
  onPasswordSuccess: () => void;
}) {
  const { t } = useLang();
  return (
    <div className="app-shell px-4" style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Block strong className="login-card !m-0 w-full max-w-sm !p-5">
        <div className="flex justify-end">
          <LanguageToggle />
        </div>
        <div className="mb-6 mt-2 text-center">
          <h1 className="m-0 mb-1 text-3xl font-bold">{t('login.appName')}</h1>
          <div className="mb-3 text-base ink-muted">{t('login.subtitle')}</div>
          <p className="m-0 text-sm leading-normal ink-muted">{t('login.intro')}</p>
        </div>
        {mode === 'password' ? (
          <PasswordLoginForm onSuccess={onPasswordSuccess} />
        ) : (
          <Button rounded onClick={onPkce} disabled={mode === null} className="!h-11">
            {mode === null ? t('login.checking') : t('login.cityGuard')}
          </Button>
        )}
      </Block>
    </div>
  );
}
