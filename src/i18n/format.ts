import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { localeTag } from './languages';

/**
 * All money, number and date formatting goes through here, always with a locale.
 * Never build these strings by concatenation in components.
 */

const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>();

function numberFormat(locale: string, opts: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `n|${locale}|${JSON.stringify(opts)}`;
  let f = cache.get(key) as Intl.NumberFormat | undefined;
  if (!f) {
    f = new Intl.NumberFormat(locale, opts);
    cache.set(key, f);
  }
  return f;
}

function dateFormat(locale: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `d|${locale}|${JSON.stringify(opts)}`;
  let f = cache.get(key) as Intl.DateTimeFormat | undefined;
  if (!f) {
    f = new Intl.DateTimeFormat(locale, opts);
    cache.set(key, f);
  }
  return f;
}

/** ₦15,000 (no kobo; prices in Lumen are whole naira). */
export function formatNaira(amount: number, locale: string): string {
  return numberFormat(locale, {
    style: 'currency',
    currency: 'NGN',
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(amount);
}

export function formatNumber(value: number, locale: string, opts: Intl.NumberFormatOptions = {}): string {
  return numberFormat(locale, opts).format(value);
}

/** 4.7 (one decimal, for ratings) */
export function formatRating(value: number, locale: string): string {
  return numberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
}

/** 4.2 MB style sizes are built in locale strings; this formats the number part. */
export function formatDecimal(value: number, locale: string): string {
  // Small measured sizes (a 3 KB lesson) must never read as "0 MB".
  if (value > 0 && value < 0.1) return numberFormat(locale, { maximumFractionDigits: 2 }).format(Math.max(0.01, value));
  return numberFormat(locale, { maximumFractionDigits: 1 }).format(value);
}

export type DateStyle = 'short' | 'medium' | 'long' | 'weekday' | 'weekdayNarrow' | 'weekdayShort' | 'dayNumber' | 'monthYear' | 'dayMonth';

const DATE_STYLES: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  short: { day: 'numeric', month: 'short' }, // 12 Dec
  medium: { day: 'numeric', month: 'short', year: 'numeric' }, // 12 Dec 2026
  long: { day: 'numeric', month: 'long', year: 'numeric' }, // 12 December 2026
  weekday: { weekday: 'short', day: 'numeric', month: 'short' }, // Thu, 12 Dec
  weekdayNarrow: { weekday: 'narrow' }, // T
  weekdayShort: { weekday: 'short' }, // Wed
  dayNumber: { day: 'numeric' }, // 2
  monthYear: { month: 'short', year: 'numeric' }, // Oct 2026
  dayMonth: { day: 'numeric', month: 'short' }, // 30 Dec (same as short; named for payment plans)
};

export function formatDate(date: Date | string | number, locale: string, style: DateStyle = 'medium'): string {
  const d = date instanceof Date ? date : new Date(date);
  return dateFormat(locale, DATE_STYLES[style]).format(d);
}

/** 'A, B and C' with the locale's own conjunction. */
const listFormats = new Map<string, Intl.ListFormat>();
// Some browsers accept these locales but still use English conjunctions.
const LIST_CONJUNCTIONS: Record<string, string> = { ha: 'da', yo: 'àti', ig: 'na' };

export function formatList(items: string[], locale: string): string {
  if (items.length < 2) return items.join('');
  const conjunction = LIST_CONJUNCTIONS[locale.split('-')[0]];
  if (conjunction) return `${items.slice(0, -1).join(', ')} ${conjunction} ${items.at(-1)}`;
  try {
    let lf = listFormats.get(locale);
    if (!lf) {
      lf = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' });
      listFormats.set(locale, lf);
    }
    return lf.format(items);
  } catch {
    return items.join(', ');
  }
}

/** Splits a price into 3 instalments that add up exactly to the total. */
export function splitInstalments(total: number, parts = 3): number[] {
  const base = Math.floor(total / parts);
  const remainder = total - base * parts;
  return Array.from({ length: parts }, (_, i) => (i === 0 ? base + remainder : base));
}

/** Formatters bound to the current UI language. */
export function useFormat() {
  const { i18n } = useTranslation();
  const locale = localeTag(i18n.language);
  return useMemo(
    () => ({
      locale,
      naira: (amount: number) => formatNaira(amount, locale),
      number: (value: number, opts?: Intl.NumberFormatOptions) => formatNumber(value, locale, opts),
      rating: (value: number) => formatRating(value, locale),
      decimal: (value: number) => formatDecimal(value, locale),
      date: (date: Date | string | number, style?: DateStyle) => formatDate(date, locale, style),
      list: (items: string[]) => formatList(items, locale),
    }),
    [locale],
  );
}
