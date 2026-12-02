import type { IntentLexicon } from '../types';
import { en } from './en';

/** Lexicons by UI language. Phase 6 adds ha / yo / ig here. */
const LEXICONS: Record<string, IntentLexicon> = { en };

export function lexiconFor(language: string): IntentLexicon {
  return LEXICONS[language] ?? en;
}
