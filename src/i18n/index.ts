import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../locales/en.json';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from './languages';
import { pseudoPostProcessor } from './pseudo';

/**
 * i18n bootstrap. Phases 1–5 bundle English only. Phase 6 adds ha/yo/ig as
 * lazy-loaded bundles (i18n.addResourceBundle) so English users don't pay for them.
 */
export const resources = {
  en: { translation: en },
} as const;

void i18n
  .use(pseudoPostProcessor)
  .use(initReactI18next)
  .init({
    resources,
    lng: DEFAULT_LANGUAGE,
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: [...SUPPORTED_LANGUAGES],
    interpolation: { escapeValue: false }, // React already escapes
    returnNull: false,
    postProcess: [],
  });

/** <html lang> and the document title always follow the active language. */
function syncDocument(lng: string) {
  document.documentElement.lang = lng;
  document.documentElement.dir = i18n.dir(lng);
  document.title = i18n.t('app.documentTitle');
}
syncDocument(i18n.language);
i18n.on('languageChanged', syncDocument);

/** Turns the long-text stress test on or off for the whole app. */
export function setPseudoLocale(on: boolean) {
  const current = i18n.options.postProcess;
  const isOn = Array.isArray(current) && current.includes('pseudo');
  if (on === isOn) return;
  i18n.options.postProcess = on ? ['pseudo'] : [];
  // Re-emit so every useTranslation() consumer re-renders with the new output.
  void i18n.changeLanguage(i18n.language);
}

export default i18n;
