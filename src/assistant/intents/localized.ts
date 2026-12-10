import type { IntentLexicon } from '../types';
import { normalize } from '../matcher';
import { en } from './en';

type Additions = Partial<Omit<IntentLexicon, 'levels' | 'categories'>> & {
  levels: Partial<IntentLexicon['levels']>;
  categories: Partial<IntentLexicon['categories']>;
};

/** Keep English aliases too: learners often mix languages and technical terms. */
function extend(additions: Additions): IntentLexicon {
  const result: IntentLexicon = { ...en, levels: { ...en.levels }, categories: { ...en.categories } };
  const fields = ['human', 'progress', 'fee', 'next', 'search', 'greeting', 'thanks', 'thisCourse', 'free', 'paid', 'certificate', 'short', 'stopWords'] as const;
  for (const field of fields) result[field] = [...en[field], ...(additions[field] ?? [])].map(normalize);
  for (const level of Object.keys(en.levels) as Array<keyof IntentLexicon['levels']>) {
    result.levels[level] = [...en.levels[level], ...(additions.levels[level] ?? [])].map(normalize);
  }
  for (const category of Object.keys(en.categories) as Array<keyof IntentLexicon['categories']>) {
    result.categories[category] = [...en.categories[category], ...(additions.categories[category] ?? [])].map(normalize);
  }
  // Accept the English patterns as well as the selected language, preserving capture groups.
  result.durationUnder = new RegExp(`${en.durationUnder.source}|${additions.durationUnder?.source ?? '(?!)'}`);
  result.durationAtMost = new RegExp(`${en.durationAtMost.source}|${additions.durationAtMost?.source ?? '(?!)'}`);
  return result;
}

export const ha = extend({
  human: ['mutum', 'mai ba da shawara'],
  progress: ['ina na kai', 'yaya nake yi', 'ci gabana', 'nawa ya rage'],
  fee: ['nawa ne', 'farashi', 'kuɗin', 'kudin', 'nawa zan biya'],
  next: ['me zan yi na gaba', 'mataki na gaba', 'ina na tsaya'],
  search: ['nemo', 'nuna mini', 'kwas', 'kwasa-kwasai', 'koya', 'koyo'],
  greeting: ['sannu', 'barka da safe', 'barka da yamma'], thanks: ['na gode', 'nagode'],
  thisCourse: ['wannan kwas', 'wannan'], free: ['kyauta'], paid: ['mai biya'], certificate: ['satifiket', 'takardar shaida'], short: ['gajere', 'gajeren'],
  levels: { beginner: ['masu farawa', 'mafari', 'tushen'], intermediate: ['matsakaici'], advanced: ['ƙwararre', 'kwararre'] },
  categories: { 'tech-data': ['bayanai', 'fasaha', 'lamba'], design: ['zane'], business: ['kasuwanci', 'talla'], communication: ['rubutu', 'magana', 'sadarwa'], career: ['aiki', 'sana a'], finance: ['kasafin', 'ajiya', 'zuba jari'], engineering: ['injiniya', 'lantarki', 'da ira'] },
  durationUnder: /(?:ƙasa da|kasa da|bai kai)\s+(?:(?:mako|makonni)\s+)?(\d+)/,
  durationAtMost: /(?:(?:mako|makonni)\s+)?(\d+)\s*(?:(?:mako|makonni)\s+)?ko ƙasa/,
  stopWords: ['a', 'da', 'na', 'ne', 'ba', 'ni', 'mini', 'ga', 'ka', 'kai', 'cikin', 'mai', 'masu', 'tare', 'bai', 'makonni', 'mako'],
});

export const yo = extend({
  human: ['ènìyàn', 'olùdámọ̀ràn'],
  progress: ['báwo ni mo ṣe jìnnà', 'báwo ni mo ṣe ń ṣe', 'ìlọsíwájú mi', 'mélòó ló kù'],
  fee: ['èló ni owó', 'iye owó', 'ìsanwó'],
  next: ['kí ni kí n ṣe tẹ̀lé', 'ìgbésẹ̀ tó kàn', 'níbi tí mo dúró'],
  search: ['wá', 'fi hàn mí', 'kọ́ọ̀sì', 'kọ́'],
  greeting: ['ẹ n lẹ́', 'ẹ káàrọ̀', 'ẹ káalẹ́'], thanks: ['ẹ ṣé', 'o ṣeun'],
  thisCourse: ['kọ́ọ̀sì yìí', 'èyí'], free: ['ọ̀fẹ́', 'lọ́fẹ̀ẹ́'], paid: ['oníwó'], certificate: ['ìwé-ẹ̀rí'], short: ['kúkúrú', 'kíákíá'],
  levels: { beginner: ['alákọ̀ọ́bẹ̀rẹ̀', 'olùbẹ̀rẹ̀', 'ìpìlẹ̀'], intermediate: ['àárín'], advanced: ['ògbóǹkangí', 'àmòye'] },
  categories: { 'tech-data': ['dátà', 'ìmọ̀ ẹ̀rọ', 'kóòdù'], design: ['ìṣètò ui', 'àwòrán'], business: ['iṣòwò', 'òwò', 'ìpolówó'], communication: ['ìkọ̀wé', 'sísọ̀rọ̀', 'ìbánisọ̀rọ̀'], career: ['iṣẹ́', 'ìfọ̀rọ̀wánilẹ́nuwò'], finance: ['ìṣúná', 'ìnáwó', 'ìpamọ́', 'ìdókòwò'], engineering: ['ẹ̀rọ iná', 'àyíká iná'] },
  durationUnder: /(?:kere ju|ti ko to)\s+(?:ose\s+)?(\d+)/,
  durationAtMost: /(?:laarin\s+ose\s+)?(\d+)\s*(?:ose\s+)?(?:tabi kere si i|pere)/,
  stopWords: ['ni', 'mo', 'o', 'mi', 'fun', 'ati', 'ti', 'to', 'yi', 'yii', 'ninu', 'pelu', 'kan', 're', 'fi', 'han', 'ose', 'ju'],
});

export const ig = extend({
  human: ['mmadụ', 'onye ndụmọdụ'],
  progress: ['eruola m ebee', 'kedu ka m si eme', 'ọganihu m', 'ole fọdụrụ'],
  fee: ['ego ole', 'ọnụahịa', 'ịkwụ ụgwọ'],
  next: ['gịnị ka m ga-eme ọzọ', 'nzọụkwụ ọzọ', 'ebe m kwụsịrị'],
  search: ['chọta', 'gosi m', 'kọọsụ', 'mụta'],
  greeting: ['ndewo', 'ndeewo', 'ụtụtụ ọma', 'mgbede ọma'], thanks: ['daalụ', 'imeela'],
  thisCourse: ['kọọsụ a', 'nke a'], free: ["n'efu", 'n efu'], paid: ['akwụ ụgwọ'], certificate: ['asambodo'], short: ['obere', 'ngwa ngwa'],
  levels: { beginner: ['ndị mbido', 'onye mbido', 'ntọala'], intermediate: ['etiti'], advanced: ['ọkachamara'] },
  categories: { 'tech-data': ['teknụzụ', 'data', 'koodu'], design: ['imewe', 'eserese'], business: ['azụmahịa', 'ahịa'], communication: ['ide', 'okwu', 'nkwurịta'], career: ['ọrụ', 'ajụjụ ọnụ'], finance: ['ego', 'atụmatụ ego', 'itinye ego', 'nchekwa ego'], engineering: ['eletrọnik', 'injinịa', 'sekit'] },
  durationUnder: /(?:n'okpuru|na erughi|na-erughi)\s+(?:izu\s+)?(\d+)/,
  durationAtMost: /(?:izu\s+)?(\d+)\s*(?:izu\s+)?ma o bu obere/,
  stopWords: ['m', 'ka', 'maka', 'na', 'nke', 'a', 'gị', 'ndị', 'nwere', 'ga', 'ị', 'bụ', 'nime', 'izu'],
});
