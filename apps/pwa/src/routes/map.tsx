import { Block } from 'konsta/react';
import { useLang } from '../i18n/react';

/** Placeholder until the Map tab is built (plan Task 12). */
export function MapPage() {
  const { t } = useLang();
  return <Block className="text-center" style={{ color: 'var(--ink-dim)' }}>{t('map.soon')}</Block>;
}
