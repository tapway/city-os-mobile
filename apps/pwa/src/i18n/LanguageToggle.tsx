import { Segmented, SegmentedButton } from 'konsta/react';
import { useLang } from './react';
import type { Lang } from './index';

/** Compact EN | BM switch; the active language is aria-pressed. */
export function LanguageToggle() {
  const { lang, t, setLang } = useLang();
  const btn = (l: Lang) => (
    <SegmentedButton
      key={l}
      strong
      rounded
      active={lang === l}
      lang={l}
      aria-pressed={lang === l}
      aria-label={t(l === 'en' ? 'lang.switchToEn' : 'lang.switchToMs')}
      onClick={() => setLang(l)}
      className="!min-h-11 !min-w-11"
    >
      {t(l === 'en' ? 'lang.en' : 'lang.ms')}
    </SegmentedButton>
  );
  return (
    <Segmented
      strong
      rounded
      colors={{ strongBgIos: 'bg-black/5 dark:bg-ios-dark-surface-1', strongHighlightBgIos: 'bg-white dark:bg-primary', strongBgMaterial: 'bg-md-light-surface-variant dark:bg-md-dark-surface-variant', strongHighlightBgMaterial: 'bg-md-light-secondary-container dark:bg-md-dark-secondary-container' }}
      role="group"
      aria-label={t('lang.label')}
      className="!w-auto"
    >
      {btn('en')}
      {btn('ms')}
    </Segmented>
  );
}
