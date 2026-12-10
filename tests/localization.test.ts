import { afterEach, describe, expect, it } from 'vitest';
import { COURSES, getCourse, replaceCatalog, setCatalogLanguage } from '../src/data/courses';
import { contentText, localizeLessonPackage, localizeSavedReference } from '../src/i18n/content';
import { generatedPackage } from '../src/data/lessonContent';
import { ARDUINO_PACKAGES } from '../src/data/arduino/content';
import en from '../src/locales/en.json';
import ha from '../src/locales/ha.json';
import yo from '../src/locales/yo.json';
import ig from '../src/locales/ig.json';
import contentHa from '../src/locales/content/ha.json';
import contentYo from '../src/locales/content/yo.json';
import contentIg from '../src/locales/content/ig.json';
import { FREE_LESSON_NOTES } from '../src/data/freeLessonNotes';
import { formatList } from '../src/i18n/format';
import { lexiconFor } from '../src/assistant/intents';
import { matchIntent } from '../src/assistant/matcher';

const source = structuredClone(COURSES);
const languages = ['ha', 'yo', 'ig'];
const literalHints = new Set([
  'R = (5 − 3.2) ÷ 0.010',
  'F = C × 9 / 5 + 32',
  'analogWrite(9, analogRead(A0) / 4);',
  'arm.write(map(analogRead(A0), 0, 1023, 0, 180));',
]);
afterEach(() => { replaceCatalog(source); setCatalogLanguage('en'); });

function leaves(value: unknown, prefix = ''): Record<string, string> {
  if (typeof value === 'string') return { [prefix]: value };
  return Object.assign({}, ...Object.entries(value as Record<string, unknown>).map(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k)));
}

describe('learner localization', () => {
  it.each([['ha', ha], ['yo', yo], ['ig', ig]] as const)('understands translated assistant suggestions in %s without cloud AI', (language, bundle) => {
    setCatalogLanguage(language);
    const lexicon = lexiconFor(language);
    const context = { recentCourseIds: [] };
    const prompts = bundle.assistant.prompts;
    expect(matchIntent(prompts.findData, lexicon, context)).toMatchObject({ kind: 'search', filters: { level: 'beginner', category: 'tech-data', maxWeeksExclusive: 4 } });
    expect(matchIntent(prompts.free, lexicon, context)).toMatchObject({ kind: 'search', filters: { free: true, certificate: true } });
    expect(matchIntent(prompts.costPython, lexicon, context)).toEqual({ kind: 'fee', courseId: 'python-basics' });
    expect(matchIntent(prompts.progress, lexicon, context)).toMatchObject({ kind: 'progress' });
    expect(matchIntent(prompts.next, lexicon, context)).toEqual({ kind: 'next' });
    expect(matchIntent('Find beginner courses under 4 weeks', lexicon, context)).toMatchObject({ kind: 'search', filters: { maxWeeksExclusive: 4 } });
    expect(matchIntent('Find courses within 3 weeks', lexicon, context)).toMatchObject({ kind: 'search', filters: { maxWeeks: 3 } });
  });
  it('uses native list conjunctions even on browsers with incomplete Intl locale data', () => {
    for (const [locale, conjunction] of [['ha-NG', 'da'], ['yo-NG', 'àti'], ['ig-NG', 'na']]) {
      expect(formatList([], locale)).toBe('');
      expect(formatList(['Arduino'], locale)).toBe('Arduino');
      expect(formatList(['Arduino', 'Python'], locale)).toBe(`Arduino ${conjunction} Python`);
      expect(formatList(['Arduino', 'Python', 'Excel'], locale)).toBe(`Arduino, Python ${conjunction} Excel`);
    }
    expect(formatList(['Arduino', 'Python'], 'en-NG')).toBe('Arduino and Python');
  });
  it.each(languages)('translates every catalogue title, summary, objective and outline in %s', language => {
    setCatalogLanguage(language);
    for (const canonical of source) {
      const actual = getCourse(canonical.id)!;
      expect(actual.title).not.toBe(canonical.title);
      expect(actual.summary).not.toBe(canonical.summary);
      actual.objectives.forEach((o, i) => expect(o).not.toBe(canonical.objectives[i]));
      actual.modules.forEach((m, i) => {
        expect(m.id).toBe(canonical.modules[i].id);
        expect(m.title).not.toBe(canonical.modules[i].title);
        m.lessons.forEach((l, j) => {
          expect(l.id).toBe(canonical.modules[i].lessons[j].id);
          expect(l.title).not.toBe(canonical.modules[i].lessons[j].title);
          expect({ ...l, title: canonical.modules[i].lessons[j].title }).toEqual(canonical.modules[i].lessons[j]);
        });
      });
      expect(actual.availableLanguages).toEqual(canonical.availableLanguages);
      expect(actual.reviews).toEqual(canonical.reviews);
    }
  });

  it('retains the language on live catalogue updates and restores English without accumulating translations', () => {
    const canonical = structuredClone(source[0]);
    setCatalogLanguage('ha');
    replaceCatalog([{ ...canonical, rating: 4.9 }]);
    expect(COURSES[0].title).toBe(contentText(canonical.title, 'ha'));
    expect(COURSES[0].rating).toBe(4.9);
    setCatalogLanguage('yo');
    setCatalogLanguage('ig');
    setCatalogLanguage('en');
    expect(COURSES).toEqual([{ ...canonical, rating: 4.9 }]);
    expect(source[0]).toEqual(canonical);
  });

  it('keeps newly edited source copy rather than substituting an outdated translation', () => {
    setCatalogLanguage('ha');
    replaceCatalog([{ ...source[0], title: 'Newly published course title' }]);
    expect(COURSES[0].title).toBe('Newly published course title');
  });

  it('updates course references in saved chats across languages without rewriting the conversation', () => {
    const title = source[0].title;
    const savedTitle = contentText(title, 'ha');
    expect(localizeSavedReference(savedTitle, 'yo')).toBe(contentText(title, 'yo'));
    expect(localizeSavedReference(savedTitle, 'ig')).toBe(contentText(title, 'ig'));
    expect(localizeSavedReference(savedTitle, 'en')).toBe(title);
    expect(localizeSavedReference('Amina', 'yo')).toBe('Amina');
  });

  it.each(languages)('translates generated readings and quizzes in %s without changing cached source packages', language => {
    const course = source.find(c => c.id === 'python-basics')!;
    const module = course.modules[0];
    const lesson = { ...module.lessons[0], type: 'reading' as const };
    const pkg = generatedPackage(course, module, lesson);
    const saved = structuredClone(pkg);
    const display = localizeLessonPackage(pkg, language);
    expect(display.reading!.intro).not.toContain('In this reading');
    expect(display.reading!.intro).toContain(contentText(lesson.title, language));
    expect(display.reading!.sections[0].body).not.toContain('is about small steps');
    const quiz = generatedPackage(course, module, { ...lesson, type: 'quiz' });
    const questions = localizeLessonPackage(quiz, language).quiz!;
    expect(questions[0].question).not.toContain('Which of these');
    expect(questions[0].explanation).not.toContain('is one of the goals');
    expect(questions.map(q => [q.id, q.answer])).toEqual(quiz.quiz!.map(q => [q.id, q.answer]));
    expect(pkg).toEqual(saved);
  });

  it.each(languages)('preserves every Arduino sketch, exercise solution, pin and simulator label in %s', language => {
    for (const pkg of Object.values(ARDUINO_PACKAGES)) {
      const saved = structuredClone(pkg);
      const localized = localizeLessonPackage(pkg, language);
      pkg.sections?.forEach((section, i) => section.blocks.forEach((b, j) => {
        const actual = localized.sections![i].blocks[j];
        if ('text' in b) expect(contentText(b.text, language), b.text).not.toBe(b.text);
        if (b.type === 'list') for (const item of b.items) expect(contentText(item, language), item).not.toBe(item);
        if ('caption' in b && b.caption) expect(contentText(b.caption, language), b.caption).not.toBe(b.caption);
        if (b.type === 'exercise') {
          expect(contentText(b.prompt, language), b.prompt).not.toBe(b.prompt);
          // Four hints consist entirely of executable code or a formula.
          if (b.hint && !literalHints.has(b.hint)) expect(contentText(b.hint, language), b.hint).not.toBe(b.hint);
        }
        if (b.type === 'simulator') expect(actual).toEqual(b);
        if (b.type === 'code') expect(actual).toMatchObject({ code: b.code, language: b.language });
        if (b.type === 'exercise') expect(actual).toMatchObject({ solution: b.solution });
      }));
      expect(pkg).toEqual(saved);
    }
  });

  const english = leaves(en);
  it.each([['ha', ha], ['yo', yo], ['ig', ig]] as const)('%s covers course pages and all practice lab controls, with matching placeholders', (_, bundle) => {
    const translated = leaves(bundle);
    const variables = (s: string) => [...s.matchAll(/{{[^}]+}}/g)].map(m => m[0]).sort();
    const developerOnly = /^(styleguide|dev|admin)\./;
    for (const [key, value] of Object.entries(english)) {
      if (!developerOnly.test(key)) expect(translated[key], key).toBeDefined();
      if (translated[key]) expect(variables(translated[key]), key).toEqual(variables(value));
    }
    expect(translated['nav.help']).not.toMatch(/advisor/i);
  });

  it.each(languages)('translates the free video notes and every quiz in %s', language => {
    for (const paragraph of Object.values(FREE_LESSON_NOTES).flat()) expect(contentText(paragraph, language)).not.toBe(paragraph);
    for (const course of source) for (const module of course.modules) for (const lesson of module.lessons) {
      if (lesson.type !== 'quiz') continue;
      const pkg = course.id === 'arduino-foundations' ? ARDUINO_PACKAGES[`${course.id}:${module.id}/${lesson.id}`] : generatedPackage(course, module, lesson);
      expect(pkg?.quiz, `${course.id}:${lesson.id}`).toBeDefined();
      for (const q of pkg.quiz!) {
        expect(contentText(q.question, language), q.question).not.toBe(q.question);
      }
    }
  });

  it.each([contentHa, contentYo, contentIg])('preserves placeholders and numeric technical details throughout a content dictionary', dictionary => {
    const placeholders = (s: string) => [...s.matchAll(/{{\w+}}/g)].map(m => m[0]).sort();
    const numbers = (s: string) => [...s.matchAll(/\d+(?:[.,]\d+)*/g)].map(m => m[0]).sort();
    for (const [original, translation] of Object.entries(dictionary)) {
      expect(placeholders(translation), original).toEqual(placeholders(original));
      expect(numbers(translation), original).toEqual(numbers(original));
    }
  });
});
