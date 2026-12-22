import { useEffect, useMemo, useRef, useSyncExternalStore, type FormEvent } from 'react';
import { Button } from '@city-os/ui';
import {
  createPasswordLoginController,
  submitPasswordLogin,
  type LoginState,
} from '../lib/password-login';
import { useLang } from '../i18n/react';

const fieldStyle = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '10px 12px',
  fontSize: 16, // >=16px stops iOS zooming the page on focus
  background: 'rgba(0,0,0,0.25)',
  color: 'var(--ink, inherit)',
  border: '1px solid var(--line, rgba(255,255,255,0.25))',
  borderRadius: 4,
} as const;

const labelStyle = { display: 'block', fontSize: 12, textAlign: 'left', marginBottom: 4 } as const;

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
    <p role="alert" style={{ color: 'var(--red, #ff6b6b)', fontSize: 12, lineHeight: 1.4, margin: '0 0 14px' }}>
      {t(error)}
    </p>
  );

  if (step === 'code') {
    const handleCode = (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      onCode(String(new FormData(e.currentTarget).get('otp') ?? ''));
    };
    return (
      <form onSubmit={handleCode} aria-busy={busy} noValidate style={{ textAlign: 'left' }}>
        <h2 style={{ margin: '0 0 4px', fontSize: 18 }}>{t('login.codeTitle')}</h2>
        <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--ink-dim)' }}>
          {t('login.codeHint', { username })}
        </p>
        <div style={{ marginBottom: 14 }}>
          <label htmlFor="login-otp" className="hud-label" style={labelStyle}>
            {t('login.code')}
          </label>
          <input
            id="login-otp"
            name="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={8}
            autoFocus
            required
            disabled={busy}
            style={{ ...fieldStyle, fontSize: 22, letterSpacing: '0.3em' }}
          />
        </div>
        {errorLine}
        <Button type="submit" size="lg" disabled={busy} style={{ width: '100%' }}>
          {busy ? t('login.submitting') : t('login.submit')}
        </Button>
        <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
          <Button type="button" variant="ghost" disabled={busy} onClick={onBack}>
            {t('login.back')}
          </Button>
          {showNoCode && (
            <Button type="button" variant="ghost" disabled={busy} onClick={onSkipCode} data-testid="login-no-code">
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
    <form onSubmit={handle} aria-busy={busy} noValidate style={{ textAlign: 'left' }}>
      <div style={{ marginBottom: 14 }}>
        <label htmlFor="login-username" className="hud-label" style={labelStyle}>
          {t('login.username')}
        </label>
        <input
          id="login-username"
          name="username"
          type="text"
          inputMode="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          disabled={busy}
          defaultValue={username}
          style={fieldStyle}
        />
      </div>
      <div style={{ marginBottom: 14 }}>
        <label htmlFor="login-password" className="hud-label" style={labelStyle}>
          {t('login.password')}
        </label>
        <input
          id="login-password"
          name="password"
          type="password"
          inputMode="text"
          autoComplete="current-password"
          required
          disabled={busy}
          style={fieldStyle}
        />
      </div>
      {errorLine}
      <Button type="submit" size="lg" disabled={busy} style={{ width: '100%' }}>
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
