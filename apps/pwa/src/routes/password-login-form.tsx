import { useEffect, useMemo, useRef, useSyncExternalStore, type FormEvent } from 'react';
import { Button, List, ListInput } from 'konsta/react';
import {
  createPasswordLoginController,
  submitPasswordLogin,
  type LoginState,
} from '../lib/password-login';
import { useLang } from '../i18n/react';

/** Presentational: the markup for the form, driven entirely by props. */
export function PasswordLoginFields({
  busy,
  error,
  onSubmit,
}: LoginState & { onSubmit: (username: string, password: string) => void }) {
  const { t } = useLang();
  const handle = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    onSubmit(String(data.get('username') ?? ''), String(data.get('password') ?? ''));
  };

  return (
    <form onSubmit={handle} aria-busy={busy} noValidate className="text-left">
      <List strong inset className="!mx-0 !mt-0">
        <ListInput
          inputId="login-username"
          name="username"
          type="text"
          inputMode="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          disabled={busy}
          label={<label htmlFor="login-username">{t('login.username')}</label>}
        />
        <ListInput
          inputId="login-password"
          name="password"
          type="password"
          inputMode="text"
          autoComplete="current-password"
          required
          disabled={busy}
          label={<label htmlFor="login-password">{t('login.password')}</label>}
        />
      </List>
      {error && (
        <p role="alert" className="mb-3 text-sm leading-snug" style={{ color: 'var(--danger)' }}>
          {t(error)}
        </p>
      )}
      <Button type="submit" rounded large disabled={busy}>
        {busy ? t('login.submitting') : t('login.submit')}
      </Button>
    </form>
  );
}

/** Wires the form to /auth/password-login. `onSuccess` runs the post-sign-in routing. */
export function PasswordLoginForm({ onSuccess }: { onSuccess: () => void }) {
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  });
  const controller = useMemo(
    () =>
      createPasswordLoginController({
        submit: submitPasswordLogin,
        onSuccess: () => onSuccessRef.current(),
      }),
    [],
  );
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  return <PasswordLoginFields {...state} onSubmit={(u, p) => void controller.submit(u, p)} />;
}
