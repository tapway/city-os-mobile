import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { Button, List, ListInput } from 'konsta/react';
import {
  createPasswordLoginController,
  submitPasswordLogin,
  type LoginState,
} from '../lib/password-login';
import { useLang } from '../i18n/react';
import { PasswordInput } from './password-input';

export const CODE_LENGTH = 6;

interface FieldHandlers {
  onNext: (username: string, password: string) => void;
  onCode: (code: string) => void;
  onSkipCode: () => void;
  onBack: () => void;
}

/**
 * Six boxes over one real input: paste, the phone's code autofill and the
 * screen reader all work on the input, the boxes only show the digits.
 */
function CodeBoxes({ disabled, invalid }: { disabled: boolean; invalid: boolean }) {
  const { t } = useLang();
  const [code, setCode] = useState('');
  const [focused, setFocused] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  // A rejected code is cleared so the next one can be typed straight away.
  useEffect(() => {
    if (!invalid || disabled) return;
    setCode('');
    input.current?.focus();
  }, [invalid, disabled]);
  return (
    <div className="relative mx-auto flex w-full max-w-[18rem] justify-center gap-2">
      {Array.from({ length: CODE_LENGTH }, (_, i) => {
        const on = focused && !disabled && (i === code.length || (i === CODE_LENGTH - 1 && code.length === CODE_LENGTH));
        return (
          <div
            key={i}
            aria-hidden="true"
            data-testid="otp-box"
            className={`otp-box num${on ? ' otp-box-on' : ''}${invalid ? ' otp-box-bad' : ''}`}
          >
            {code[i] ?? ''}
          </div>
        );
      })}
      <input
        ref={input}
        id="login-otp"
        name="otp"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={CODE_LENGTH}
        autoFocus
        required
        disabled={disabled}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        aria-label={t('login.code')}
        aria-invalid={invalid || undefined}
        className="otp-input"
      />
    </div>
  );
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
    <p role="alert" className="m-0 mt-3 text-sm leading-snug" style={{ color: 'var(--danger)' }}>
      {t(error)}
    </p>
  );

  if (step === 'code') {
    const handleCode = (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      onCode(String(new FormData(e.currentTarget).get('otp') ?? ''));
    };
    return (
      <form onSubmit={handleCode} aria-busy={busy} noValidate>
        <h2 className="m-0 mb-1 text-lg font-semibold">{t('login.codeTitle')}</h2>
        <p className="m-0 mb-4 text-sm ink-muted">{t('login.codeHint', { username })}</p>
        <CodeBoxes disabled={busy} invalid={!!error} />
        {errorLine}
        <Button type="submit" rounded disabled={busy} className="!mt-5 !h-11">
          {busy ? t('login.verifying') : t('login.verify')}
        </Button>
        <div className="mt-2 flex flex-wrap justify-between gap-2">
          <Button type="button" clear inline disabled={busy} onClick={onBack} className="!h-11 !w-auto !px-0">
            {t('login.back')}
          </Button>
          {showNoCode && (
            <Button
              type="button"
              clear
              inline
              disabled={busy}
              onClick={onSkipCode}
              className="!h-11 !w-auto !px-0"
              data-testid="login-no-code"
            >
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
      <List className="login-fields !m-0">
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
      <Button type="submit" rounded disabled={busy} className="!mt-5 !h-11">
        {busy ? t('login.submitting') : t('login.submit')}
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
