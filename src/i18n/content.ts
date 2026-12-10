import ha from '../locales/content/ha.json';
import yo from '../locales/content/yo.json';
import ig from '../locales/content/ig.json';
import type { Course } from '../data/types';
import type { LessonBlock, LessonPackage } from '../shared/lessonPackage';

/** Source-matched translations never override a newly edited, untranslated lesson. */
const dictionaries: Record<string, Readonly<Record<string, string>>> = { ha, yo, ig };
const originalReferences = Object.fromEntries(Object.values(dictionaries).flatMap(d => Object.entries(d).map(([source, translation]) => [translation, source])));
const folded = Object.fromEntries(Object.entries(dictionaries).map(([language, d]) => [language, Object.fromEntries(Object.entries(d).map(([k, v]) => [k.toLocaleLowerCase('en'), v]))]));
const templates = Object.fromEntries(Object.entries(dictionaries).map(([language, d]) => [language,
  Object.entries(d).filter(([source]) => source.includes('{{')).map(([source, target]) => {
    const names = [...source.matchAll(/{{(\w+)}}/g)].map(m => m[1]);
    const escaped = source.split(/{{\w+}}/).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return { pattern: new RegExp(`^${escaped.join('(.+?)')}$`, 's'), names, target };
  }),
]));

export function contentText(source: string, language: string): string {
  const locale = language.split('-')[0];
  const exact = dictionaries[locale]?.[source] ?? folded[locale]?.[source.toLocaleLowerCase('en')];
  if (exact !== undefined) return exact;
  for (const { pattern, names, target } of templates[locale] ?? []) {
    const match = pattern.exec(source);
    if (!match) continue;
    const values = Object.fromEntries(names.map((name, i) => [name, contentText(match[i + 1], locale)]));
    return target.replace(/{{(\w+)}}/g, (_, name: string) => values[name]);
  }
  return source;
}

/** Older chat params may contain a course title saved in a different language. */
export function localizeSavedReference(value: string, language: string): string {
  return contentText(originalReferences[value] ?? value, language);
}

export function localizeCourse(course: Course, language: string): Course {
  if (!dictionaries[language.split('-')[0]]) return course;
  const text = (s: string) => contentText(s, language);
  return {
    ...course,
    title: text(course.title),
    summary: text(course.summary),
    objectives: course.objectives.map(text),
    instructor: { ...course.instructor, title: text(course.instructor.title), bio: text(course.instructor.bio) },
    modules: course.modules.map(m => ({ ...m, title: text(m.title), lessons: m.lessons.map(l => ({ ...l, title: text(l.title) })) })),
    // Reviews are user-authored; availableLanguages describes the actual media, not its UI.
  };
}

/** Translate a presentation copy; downloaded packages, code and simulator state stay canonical. */
export function localizeLessonPackage(pkg: LessonPackage, language: string): LessonPackage {
  if (!dictionaries[language.split('-')[0]]) return pkg;
  const text = (s: string) => contentText(s, language);
  const optional = (s: string | undefined) => s === undefined ? undefined : text(s);
  const block = (b: LessonBlock): LessonBlock => {
    switch (b.type) {
      case 'p': case 'h': case 'callout': return { ...b, text: text(b.text) };
      case 'list': return { ...b, items: b.items.map(text) };
      case 'table': return { ...b, head: b.head.map(text), rows: b.rows.map(r => r.map(text)), caption: optional(b.caption) };
      case 'code': return { ...b, caption: optional(b.caption) };
      case 'diagram': return { ...b, caption: text(b.caption) };
      case 'exercise': return { ...b, prompt: text(b.prompt), hint: optional(b.hint) };
      // Labels are translated at render time: the simulator uses canonical sensor labels.
      case 'simulator': return b;
    }
  };
  return {
    ...pkg,
    reading: pkg.reading && {
      ...pkg.reading,
      intro: text(pkg.reading.intro),
      sections: pkg.reading.sections.map(s => ({ heading: text(s.heading), body: text(s.body) })),
      tip: text(pkg.reading.tip),
    },
    transcript: pkg.transcript?.map(text),
    quiz: pkg.quiz?.map(q => ({ ...q, question: text(q.question), options: q.options.map(text), explanation: text(q.explanation) })),
    sections: pkg.sections?.map(s => ({ ...s, blocks: s.blocks.map(block) })),
    capabilities: { ...pkg.capabilities, needsInternet: pkg.capabilities.needsInternet?.map(text), needsHardware: pkg.capabilities.needsHardware?.map(text) },
  };
}
