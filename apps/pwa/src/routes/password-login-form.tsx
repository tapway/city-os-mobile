import { useEffect, useMemo, useRef, useSyncExternalStore, type FormEvent } from 'react';
import { Button, List, ListInput } from 'konsta/react';
import {
  createPasswordLoginController,
  submitPasswordLogin,
  type LoginState,
} from '../lib/password-login';
import { useLang } from '../i18n/react';
import { PasswordInput } from './password-input';

interface FieldHandlers {
  onNext: (username: string, password: string) => void;
  onCode: (code: string) => void;
  onSkipCode: () => void;
  onBack: () => void;
}

/** Presentational: the two sign-in pages (password, then code), driven entirely by props. */
export function PasswordLoginFields({
  busy,
  error,
  step,
  username,
  showNoCode,
  onNext,
  onCode,
  onSkipCode,
  onBack,
}: LoginState & FieldHandlers) {
  const { t } = useLang();
  const errorLine = error && (
    <p role="alert" className="mb-3 text-sm leading-snug" style={{ color: 'var(--danger)' }}>
      {t(error)}
    </p>
  );

  if (step === 'code') {
    const handleCode = (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      onCode(String(new FormData(e.currentTarget).get('otp') ?? ''));
    };
    return (
      <form onSubmit={handleCode} aria-busy={busy} noValidate className="text-left">
        <h2 className="m-0 mb-1 text-xl font-medium">{t('login.codeTitle')}</h2>
        <p className="m-0 mb-3 text-sm ink-muted">{t('login.codeHint', { username })}</p>
        <List strong inset className="!mx-0 !mt-0">
          <ListInput
            inputId="login-otp"
            name="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={8}
            autoFocus
            required
            disabled={busy}
            inputClassName="num !text-2xl tracking-[0.3em]"
            label={<label htmlFor="login-otp">{t('login.code')}</label>}
          />
        </List>
        {errorLine}
        <Button type="submit" rounded large disabled={busy}>
          {busy ? t('login.submitting') : t('login.submit')}
        </Button>
        <div className="mt-3 flex flex-wrap justify-between gap-2">
          <Button type="button" clear inline disabled={busy} onClick={onBack} className="!w-auto">
            {t('login.back')}
          </Button>
          {showNoCode && (
            <Button type="button" clear inline disabled={busy} onClick={onSkipCode} className="!w-auto" data-testid="login-no-code">
              {t('login.noCode')}
            </Button>
          )}
        </div>
      </form>
    );
  }

  const handle = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    onNext(String(data.get('username') ?? ''), String(data.get('password') ?? ''));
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
          spellCheck="false"
          required
          disabled={busy}
          defaultValue={username}
          label={<label htmlFor="login-username">{t('login.username')}</label>}
        />
        <PasswordInput disabled={busy} />
      </List>
      {errorLine}
      <Button type="submit" rounded large disabled={busy}>
        {busy ? t('login.submitting') : t('login.next')}
      </Button>
    </form>
  );
}

/** Wires the pages to /auth/password-login. `onSuccess` runs the post-sign-in routing. */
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
  return (
    <PasswordLoginFields
      {...state}
      onNext={(u, p) => void controller.next(u, p)}
      onCode={(c) => void controller.submitCode(c)}
      onSkipCode={() => void controller.skipCode()}
      onBack={() => controller.back()}
    />
  );
}
