import type { IntentLexicon } from '../types';
import { en } from './en';
import { ha, yo, ig } from './localized';

/** On-device matching follows the same language as the learner interface. */
const LEXICONS: Record<string, IntentLexicon> = { en, ha, yo, ig };

export function lexiconFor(language: string): IntentLexicon {
  return LEXICONS[language.split('-')[0]] ?? en;
}
