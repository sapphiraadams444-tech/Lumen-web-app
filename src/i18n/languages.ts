/**
 * UI languages. English is the default; Hausa, Yorùbá and Igbo are registered with starter
 * (draft) translations, and any key they don't have yet falls back to English.
 */
export const SUPPORTED_LANGUAGES = ['en', 'ha', 'yo', 'ig'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'en';

/** BCP 47 tags used for Intl formatting (money, numbers, dates). */
export const LOCALE_TAGS: Record<Language, string> = {
  en: 'en-NG',
  ha: 'ha-NG',
  yo: 'yo-NG',
  ig: 'ig-NG',
};

/** Each language written in its own name (never translated), plus a short code for tags and pills. */
export const LANGUAGE_NAMES: Record<Language, { name: string; code: string }> = {
  en: { name: 'English', code: 'EN' },
  ha: { name: 'Hausa', code: 'HA' },
  yo: { name: 'Yorùbá', code: 'YO' },
  ig: { name: 'Igbo', code: 'IG' },
};

/** Languages a course's content can be in (the same set as the interface). */
export type ContentLanguage = Language;

export function isLanguage(value: string): value is Language {
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

export function localeTag(language: string): string {
  return isLanguage(language) ? LOCALE_TAGS[language] : LOCALE_TAGS[DEFAULT_LANGUAGE];
}
