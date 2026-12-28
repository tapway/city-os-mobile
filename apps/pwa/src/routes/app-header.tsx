import { Navbar } from 'konsta/react';
import { useLang } from '../i18n/react';

/** Top bar (Konsta Navbar): the title only. The title ellipsizes so it stays on one line. */
export function AppHeader() {
  const { t } = useLang();
  return <Navbar title={<span className="topbar-title">{t('app.header')}</span>} />;
}
