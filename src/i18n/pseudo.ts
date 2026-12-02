import type { PostProcessorModule } from 'i18next';

/**
 * Pseudo-locale for the long-text stress test.
 * - Accents letters with the diacritics Yoruba and Igbo need (ẹ ọ ṣ ị ụ ṅ + tone marks),
 *   so missing glyphs show up as a fallback font.
 * - Pads every string by about 40% with real word breaks, so layouts must wrap.
 * - Wraps in [ ] so truncated strings are obvious (the closing bracket disappears).
 * Tags like <0>…</0> and anything inside them that looks like markup are left untouched.
 */
const ACCENTS: Record<string, string> = {
  a: 'à', e: 'ẹ', i: 'ị', o: 'ọ', u: 'ụ', s: 'ṣ', n: 'ṅ', c: 'ç', y: 'ý',
  A: 'À', E: 'Ẹ', I: 'Ị', O: 'Ọ', U: 'Ụ', S: 'Ṣ', N: 'Ṅ', C: 'Ç', Y: 'Ý',
};
const FILLER = ['ẹ́ṣọ̀', 'ṅkà', 'ọ̀rọ̀', 'ịbụ', 'àwọn', 'gbọ́'];

export function pseudoize(value: string): string {
  if (!value) return value;
  let out = '';
  let inTag = false;
  for (const ch of value) {
    if (ch === '<') inTag = true;
    if (!inTag) out += ACCENTS[ch] ?? ch;
    else out += ch;
    if (ch === '>') inTag = false;
  }
  const target = Math.ceil(value.length * 0.4);
  let pad = '';
  let i = 0;
  while (pad.length < target) {
    pad += ' ' + FILLER[i % FILLER.length];
    i++;
  }
  return `[${out}${pad}]`;
}

export const pseudoPostProcessor: PostProcessorModule = {
  type: 'postProcessor',
  name: 'pseudo',
  process: (value: string) => pseudoize(value),
};
