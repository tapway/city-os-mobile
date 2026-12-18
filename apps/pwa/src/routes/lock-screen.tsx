import { useState } from 'react';
import { Lock } from 'lucide-react';
import { Block, Button } from 'konsta/react';
import { unlock } from '../lib/app-lock';
import { useLang } from '../i18n/react';

/** Full screen over the app until the phone checks the officer's fingerprint or face. */
export function LockScreen({ cred, onUnlocked, onSignOut }: { cred: string; onUnlocked: () => void; onSignOut: () => void }) {
  const { t } = useLang();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const tryUnlock = async () => {
    setBusy(true);
    try {
      await unlock(cred);
      onUnlocked();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main
      className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 px-6 text-center"
      style={{ background: 'var(--bg-deep)' }}
      data-testid="app-lock"
    >
      <Lock size={48} aria-hidden="true" className="text-primary" />
      <h1 className="m-0 text-2xl font-bold">{t('lock.title')}</h1>
      {failed && <p role="alert" style={{ color: 'var(--danger)' }}>{t('lock.failed')}</p>}
      <Block className="!my-0 w-full max-w-xs space-y-3 !px-0">
        <Button rounded large onClick={() => void tryUnlock()} disabled={busy}>
          {t('lock.unlock')}
        </Button>
        <Button rounded large clear onClick={onSignOut} className="!h-11">
          {t('app.signOut')}
        </Button>
      </Block>
    </main>
  );
}
