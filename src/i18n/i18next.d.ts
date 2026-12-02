import 'i18next';
import type en from '../locales/en.json';

// Typed keys: a typo or a missing key in en.json is a compile error.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof en };
  }
}
