import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { ListInput } from 'konsta/react';
import { useLang } from '../i18n/react';

/** The sign-in password field, with an eye button to show or hide what was typed. */
export function PasswordInput({ disabled }: { disabled: boolean }) {
  const { t } = useLang();
  const [shown, setShown] = useState(false);
  return (
    <ListInput
      inputId="login-password"
      name="password"
      type={shown ? 'text' : 'password'}
      inputMode="text"
      autoComplete="current-password"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck="false"
      required
      disabled={disabled}
      inputClassName="!pr-12"
      label={<label htmlFor="login-password">{t('login.password')}</label>}
    >
      <button
        type="button"
        data-testid="password-toggle"
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? t('password.hide') : t('password.show')}
        aria-pressed={shown}
        aria-controls="login-password"
        className="absolute right-2 top-1/2 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full opacity-70"
      >
        {shown ? <EyeOff size={22} aria-hidden="true" /> : <Eye size={22} aria-hidden="true" />}
      </button>
    </ListInput>
  );
}
