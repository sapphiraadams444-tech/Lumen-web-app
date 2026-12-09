import { COURSES, getCourse } from '../data/courses';
import type { Course } from '../data/types';
import { byPopularity, popularity, scoreCourse } from '../lib/search';
import { allLessons, courseProgress } from '../lib/progress';
import { inProgressCourses } from '../lib/recommend';
import i18n from '../i18n';
import { lexiconFor } from './intents';
import { matchIntent, type SearchFilters } from './matcher';
import type { AssistantContext, AssistantReply, AssistantService, TextParam } from './types';
import { isCourseComingSoon } from '../shared/courseAvailability';

const MAX_RESULTS = 3;
const DAY_MS = 86_400_000;

function applySearchFilters(courses: Course[], f: SearchFilters): Course[] {
  return courses.filter(
    (c) =>
      (!f.level || c.level === f.level) &&
      (!f.category || c.category === f.category) &&
      (f.maxWeeksExclusive === undefined || c.durationWeeks < f.maxWeeksExclusive) &&
      (f.maxWeeks === undefined || c.durationWeeks <= f.maxWeeks) &&
      (f.free === undefined || (f.free ? c.priceNaira === 0 : c.priceNaira > 0)) &&
      (!f.certificate || c.certificate),
  );
}

/** Human-readable description of what was understood, as translatable pieces. */
function describeFilters(f: SearchFilters): TextParam[] {
  const parts: TextParam[] = [];
  if (f.level) parts.push({ key: `course.level.${f.level}` });
  if (f.category) parts.push({ key: `categories.${f.category}` });
  if (f.maxWeeksExclusive !== undefined) parts.push({ key: 'assistant.filters.under', params: { count: f.maxWeeksExclusive } });
  if (f.maxWeeks !== undefined) parts.push({ key: 'assistant.filters.atMost', params: { count: f.maxWeeks } });
  if (f.free === true) parts.push({ key: 'course.free' });
  if (f.free === false) parts.push({ key: 'assistant.filters.paid' });
  if (f.certificate) parts.push({ key: 'assistant.filters.certificate' });
  return parts;
}

function search(filters: SearchFilters, terms: string[], ctx: AssistantContext): AssistantReply {
  const rank = (list: Course[]) =>
    list
      .map((course) => ({
        course,
        score: terms.length
          ? scoreCourse(course, terms, { category: ctx.labels.category(course.category), level: ctx.labels.level(course.level) })
          : 0,
      }))
      .sort((a, b) => b.score - a.score || popularity(b.course) - popularity(a.course))
      .map((r) => r.course);

  const exact = rank(applySearchFilters(COURSES, filters));
  if (exact.length) {
    const described = describeFilters(filters);
    return {
      i18n: described.length
        ? { key: 'assistant.replies.search.found', params: { count: exact.length, filters: described } }
        : { key: 'assistant.replies.search.foundAny', params: { count: exact.length } },
      cards: [{ type: 'courses', courseIds: exact.slice(0, MAX_RESULTS).map((c) => c.id) }],
      suggestions: ['cost', 'free'],
    };
  }
  // Nothing exact: relax the strictest constraints (duration, then level) and say so.
  const relaxed = rank(applySearchFilters(COURSES, { ...filters, maxWeeks: undefined, maxWeeksExclusive: undefined, level: undefined }));
  const fallback = relaxed.length ? relaxed : byPopularity(COURSES);
  const described = describeFilters(filters);
  return {
    i18n: described.length
      ? { key: 'assistant.replies.search.relaxed', params: { filters: described } }
      : { key: 'assistant.replies.search.relaxedAny' },
    cards: [{ type: 'courses', courseIds: fallback.slice(0, MAX_RESULTS).map((c) => c.id) }],
    suggestions: ['free'],
  };
}

function fee(courseId: string | undefined, ctx: AssistantContext): AssistantReply {
  const course = courseId ? getCourse(courseId) : undefined;
  if (!course) {
    return { i18n: { key: 'assistant.replies.fee.which' }, cards: [{ type: 'courses', courseIds: byPopularity(COURSES).filter((c) => c.priceNaira > 0).slice(0, 2).map((c) => c.id) }] };
  }
  if (isCourseComingSoon(course)) return { i18n: { key: 'course.comingSoonNote' }, cards: [{ type: 'fee', courseId: course.id }], suggestions: ['free'] };
  const key = course.priceNaira === 0 ? 'assistant.replies.fee.free' : course.instalmentsAvailable ? 'assistant.replies.fee.instalments' : 'assistant.replies.fee.paid';
  return {
    i18n: { key, params: { course: course.title } },
    cards: [{ type: 'fee', courseId: course.id }],
    suggestions: ctx.state.enrolments[course.id] ? ['progress'] : ['next'],
  };
}

function progress(courseId: string | undefined, ctx: AssistantContext): AssistantReply {
  const { state } = ctx;
  if (courseId) {
    const course = getCourse(courseId)!;
    const enrolment = state.enrolments[courseId];
    if (!enrolment) {
      return { i18n: { key: 'assistant.replies.progress.notEnrolled', params: { course: course.title } }, cards: [{ type: 'courses', courseIds: [courseId] }] };
    }
    const p = courseProgress(course, enrolment.completedLessons);
    return {
      i18n: p.complete
        ? { key: 'assistant.replies.progress.complete', params: { course: course.title } }
        : {
            key: 'assistant.replies.progress.one',
            params: {
              course: course.title,
              done: p.modulesDone,
              total: p.modulesTotal,
              left: { key: 'progress.leftWithTime', params: { count: p.modulesTotal - p.modulesDone, minutes: p.minutesLeft } },
            },
          },
      cards: [{ type: 'progress', courseIds: [courseId] }],
      suggestions: ['next'],
    };
  }
  const active = inProgressCourses(state);
  if (!active.length) return { i18n: { key: 'assistant.replies.progress.none' }, suggestions: ['findData', 'free'] };
  return {
    i18n: { key: 'assistant.replies.progress.all', params: { count: active.length } },
    cards: [{ type: 'progress', courseIds: active.slice(0, 3).map((a) => a.course.id) }],
    suggestions: ['next'],
  };
}

function next(ctx: AssistantContext): AssistantReply {
  const { state } = ctx;
  const now = Date.now();
  const urgent = state.deadlines
    .map((d) => ({ d, course: getCourse(d.courseId) }))
    .filter((x) => x.course && new Date(x.d.due).getTime() - now < 3 * DAY_MS)[0];
  if (urgent?.course) {
    const ref = allLessons(urgent.course).find((l) => l.key === urgent.d.lessonKey);
    if (ref) {
      return {
        i18n: { key: 'assistant.replies.next.deadline', params: { lesson: ref.lesson.title, course: urgent.course.title } },
        cards: [{ type: 'next', courseId: urgent.course.id, lessonKey: ref.key }],
      };
    }
  }
  const active = inProgressCourses(state)[0];
  if (active) {
    return {
      i18n: { key: 'assistant.replies.next.continue', params: { course: active.course.title, minutes: active.resume.lesson.minutes } },
      cards: [{ type: 'next', courseId: active.course.id, lessonKey: active.resume.key }],
    };
  }
  return { i18n: { key: 'assistant.replies.next.none' }, suggestions: ['findData', 'free'] };
}

/** Local, offline-safe assistant. Same interface a real API-backed one would implement. */
export const localAssistant: AssistantService = {
  async reply(message, ctx) {
    const lex = lexiconFor(i18n.language);
    const intent = matchIntent(message, lex, { currentCourseId: ctx.currentCourseId, recentCourseIds: ctx.recentCourseIds });
    // A short, honest "typing" pause (also keeps replies from feeling instant/robotic).
    await new Promise((r) => setTimeout(r, 500 + Math.round(Math.random() * 400)));
    switch (intent.kind) {
      case 'search':
        return search(intent.filters, intent.terms, ctx);
      case 'fee':
        return fee(intent.courseId, ctx);
      case 'progress':
        return progress(intent.courseId, ctx);
      case 'next':
        return next(ctx);
      case 'human':
        return { i18n: { key: 'assistant.replies.human' }, suggestions: ['findData', 'progress', 'next'] };
      case 'greeting':
        return { i18n: { key: 'assistant.replies.greeting', params: { name: ctx.state.account?.name ?? '' } }, suggestions: ['findData', 'progress', 'next'] };
      case 'thanks':
        return { i18n: { key: 'assistant.replies.thanks' }, suggestions: ['next'] };
      default:
        return { i18n: { key: 'assistant.replies.fallback' }, suggestions: ['findData', 'progress', 'cost'] };
    }
  },
};
