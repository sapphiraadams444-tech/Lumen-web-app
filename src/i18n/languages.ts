/**
 * UI languages. Phase 6 adds 'ha' | 'yo' | 'ig' here and in LOCALE_TAGS,
 * plus a locale file each. Nothing else in the app hard-codes a language.
 */
export const SUPPORTED_LANGUAGES = ['en'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'en';

/** BCP 47 tags used for Intl formatting (money, numbers, dates). */
export const LOCALE_TAGS: Record<Language, string> = {
  en: 'en-NG',
};

/** Languages a course's content can be in (shown from Phase 6). */
export type ContentLanguage = 'en' | 'ha' | 'yo' | 'ig';

export function isLanguage(value: string): value is Language {
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

export function localeTag(language: string): string {
  return isLanguage(language) ? LOCALE_TAGS[language] : LOCALE_TAGS[DEFAULT_LANGUAGE];
}
