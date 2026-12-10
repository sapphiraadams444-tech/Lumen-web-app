import { COURSES } from '../data/courses';
import type { CategoryId, Level } from '../data/types';
import type { IntentLexicon } from './types';

export interface SearchFilters {
  level?: Level;
  category?: CategoryId;
  /** Strict upper bound in weeks ("under 4 weeks" → 4, exclusive). */
  maxWeeksExclusive?: number;
  /** Inclusive upper bound ("4 weeks or less" → 4). */
  maxWeeks?: number;
  free?: boolean;
  certificate?: boolean;
}

export type Intent =
  | { kind: 'human' }
  | { kind: 'progress'; courseId?: string }
  | { kind: 'fee'; courseId?: string }
  | { kind: 'next' }
  | { kind: 'search'; filters: SearchFilters; terms: string[] }
  | { kind: 'greeting' }
  | { kind: 'thanks' }
  | { kind: 'fallback' };

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, "'")
    .replace(/[^\p{L}\p{N}'\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Whole-word / whole-phrase test. */
function has(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|\\s)${escaped}(?=\\s|$)`).test(text);
}
const hasAny = (text: string, phrases: string[]) => phrases.some((p) => has(text, p));

/**
 * Finds a course named in the message ("How far am I in Python?").
 * Scores distinctive title words and tags; "this course" falls back to the page or chat context.
 */
export function findCourseMention(text: string, lex: IntentLexicon, context: { currentCourseId?: string; recentCourseIds: string[] }): string | undefined {
  const words = new Set(text.split(' ').filter((w) => w.length > 2 && !lex.stopWords.includes(w)));
  let best: { id: string; score: number } | undefined;
  for (const c of COURSES) {
    const titleWords = normalize(c.title).split(' ').filter((w) => w.length > 2 && !lex.stopWords.includes(w));
    let score = titleWords.filter((w) => words.has(w)).length * 2;
    score += c.tags.filter((tag) => !tag.includes(' ') && words.has(tag)).length;
    if (score > (best?.score ?? 0)) best = { id: c.id, score };
  }
  if (best && best.score >= 2) return best.id;
  if (hasAny(text, lex.thisCourse)) return context.currentCourseId ?? context.recentCourseIds[0];
  return context.currentCourseId && !best ? context.currentCourseId : best?.id;
}

function extractFilters(text: string, lex: IntentLexicon): SearchFilters {
  const filters: SearchFilters = {};
  for (const [level, words] of Object.entries(lex.levels) as Array<[Level, string[]]>) {
    if (hasAny(text, words)) filters.level = level;
  }
  // First category whose keyword appears (order in the lexicon = priority).
  for (const [category, words] of Object.entries(lex.categories) as Array<[CategoryId, string[]]>) {
    if (hasAny(text, words)) {
      filters.category = category;
      break;
    }
  }
  const under = text.match(lex.durationUnder);
  if (under) filters.maxWeeksExclusive = Number(under.slice(1).find(n => n !== undefined));
  const atMost = text.match(lex.durationAtMost);
  if (atMost) filters.maxWeeks = Number(atMost.slice(1).find(n => n !== undefined));
  if (!under && !atMost && hasAny(text, lex.short)) filters.maxWeeks = 2;
  if (hasAny(text, lex.free)) filters.free = true;
  else if (hasAny(text, lex.paid)) filters.free = false;
  if (hasAny(text, lex.certificate)) filters.certificate = true;
  return filters;
}

/** Order matters: specific intents first, generic search last, greeting only for short messages. */
export function matchIntent(
  raw: string,
  lex: IntentLexicon,
  context: { currentCourseId?: string; recentCourseIds: string[] },
): Intent {
  const text = normalize(raw);
  if (!text) return { kind: 'fallback' };

  if (hasAny(text, lex.human)) return { kind: 'human' };
  if (hasAny(text, lex.progress)) return { kind: 'progress', courseId: findCourseMention(text, lex, { ...context, currentCourseId: undefined }) };
  if (hasAny(text, lex.fee)) return { kind: 'fee', courseId: findCourseMention(text, lex, context) };
  if (hasAny(text, lex.next)) return { kind: 'next' };

  const filters = extractFilters(text, lex);
  const hasFilters = Object.keys(filters).length > 0;
  if (hasFilters || hasAny(text, lex.search)) {
    const known = new Set([...lex.search, ...lex.stopWords, ...lex.free, ...lex.paid, ...lex.short, ...Object.values(lex.levels).flat()]);
    const terms = text.split(' ').filter((w) => w.length > 1 && !known.has(w) && !/^\d+$/.test(w));
    return { kind: 'search', filters, terms };
  }

  const wordCount = text.split(' ').length;
  if (wordCount <= 4 && hasAny(text, lex.thanks)) return { kind: 'thanks' };
  if (wordCount <= 4 && hasAny(text, lex.greeting)) return { kind: 'greeting' };
  return { kind: 'fallback' };
}
