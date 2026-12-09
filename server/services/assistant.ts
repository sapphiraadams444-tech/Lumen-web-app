import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '../db/client';
import { generate } from '../ai';
import { ASSISTANT_APP_HELP, ASSISTANT_GENERAL, ASSISTANT_REPLY, ASSISTANT_ROUTER, TUTOR } from '../ai/prompts';
import { APP_PAGES, appGuide, type AppPage } from '../ai/appGuide';
import { env } from '../env';
import { isCourseComingSoon } from '../../src/shared/courseAvailability';
import type { Course } from '../../src/data/types';
import { allLessonKeys, getCatalog, relevance, retrieveLessonPassages, searchCourses, type CourseQuery } from './catalog';
import { getLearnerState, type ServerLearnerState } from './learner';
import { planFor } from './payments';
import { memoryForPrompt } from './memory';

/**
 * "AI that acts, not just chats". The model only (1) reads the message into a structured
 * intent and (2) phrases the answer. Everything factual (which courses exist, prices,
 * progress, next lesson) comes from the database, and the cards under the reply are built
 * here from real records, so a reply can never point at a course that does not exist.
 */

type Card =
  | { type: 'courses'; courseIds: string[] }
  | { type: 'fee'; courseId: string }
  | { type: 'progress'; courseIds: string[] }
  | { type: 'next'; courseId: string; lessonKey: string }
  | { type: 'page'; path: AppPage };

type Suggestion = 'findData' | 'progress' | 'cost' | 'next' | 'free';

export interface AssistantAnswer {
  text: string;
  cards: Card[];
  suggestions: Suggestion[];
  conversationId: string;
  /** Facts came from Lumen's records (false = general explanation, labelled in the UI). */
  grounded: boolean;
  provider: string;
}

const routerSchema = z.object({
  intent: z.enum(['search', 'progress', 'fee', 'next', 'explain', 'app', 'human', 'greeting', 'thanks', 'other']),
  query: z.string().max(200).nullable().optional(),
  category: z.enum(['tech-data', 'design', 'business', 'communication', 'career', 'finance', 'engineering']).nullable().optional(),
  level: z.enum(['beginner', 'intermediate', 'advanced']).nullable().optional(),
  maxWeeks: z.number().int().positive().max(104).nullable().optional(),
  maxWeeksExclusive: z.number().int().positive().max(104).nullable().optional(),
  free: z.boolean().nullable().optional(),
  certificate: z.boolean().nullable().optional(),
  maxPriceNaira: z.number().int().nonnegative().nullable().optional(),
  courseRef: z.string().max(200).nullable().optional(),
});

export const assistantInput = z.object({
  message: z.string().trim().min(1).max(1000),
  currentCourseId: z.string().max(80).optional(),
  recentCourseIds: z.array(z.string().max(80)).max(10).default([]),
  language: z.enum(['en', 'ha', 'yo', 'ig']).default('en'),
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  conversationId: z.string().uuid().optional(),
});

function resolveCourse(courses: Course[], ref: string | null | undefined, fallbacks: Array<string | undefined>): Course | undefined {
  if (ref) {
    const best = courses.map((c) => ({ c, s: relevance(c, ref) })).sort((a, b) => b.s - a.s)[0];
    if (best && best.s > 0) return best.c;
  }
  for (const id of fallbacks) {
    const c = id && courses.find((x) => x.id === id);
    if (c) return c;
  }
  return undefined;
}

function progressFacts(course: Course, state: ServerLearnerState) {
  const e = state.enrolments[course.id];
  if (!e) return { course: course.title, enrolled: false };
  const done = new Set(e.completedLessons);
  const modulesDone = course.modules.filter((m) => m.lessons.every((l) => done.has(`${m.id}/${l.id}`))).length;
  const remaining = course.modules.flatMap((m) => m.lessons.filter((l) => !done.has(`${m.id}/${l.id}`)).map((l) => ({ m, l })));
  return {
    course: course.title,
    enrolled: true,
    lessonsDone: done.size,
    lessonsTotal: allLessonKeys(course).length,
    modulesDone,
    modulesTotal: course.modules.length,
    minutesLeft: remaining.reduce((n, x) => n + x.l.minutes, 0),
    nextLesson: remaining[0]?.l.title ?? null,
    complete: remaining.length === 0,
    certificateEarned: state.certificates.some((c) => c.courseId === course.id),
  };
}

function nextStep(courses: Course[], state: ServerLearnerState): { courseId: string; lessonKey: string; facts: object } | undefined {
  const now = Date.now();
  const urgent = state.deadlines.find((d) => new Date(d.due).getTime() - now < 3 * 86_400_000);
  if (urgent) {
    const c = courses.find((x) => x.id === urgent.courseId);
    const l = c?.modules.flatMap((m) => m.lessons.map((ls) => ({ key: `${m.id}/${ls.id}`, ls }))).find((x) => x.key === urgent.lessonKey);
    if (c && l) return { courseId: c.id, lessonKey: l.key, facts: { reason: 'deadline', due: urgent.due, lesson: l.ls.title, course: c.title } };
  }
  const active = Object.values(state.enrolments)
    .filter((e) => e.status === 'active')
    .sort((a, b) => (b.lastStudiedAt ?? '').localeCompare(a.lastStudiedAt ?? ''));
  for (const e of active) {
    const c = courses.find((x) => x.id === e.courseId);
    if (!c) continue;
    const done = new Set(e.completedLessons);
    const keys = allLessonKeys(c);
    const key = e.lastLessonKey && !done.has(e.lastLessonKey) ? e.lastLessonKey : keys.find((k) => !done.has(k));
    if (!key) continue;
    const lesson = c.modules.flatMap((m) => m.lessons.map((l) => ({ k: `${m.id}/${l.id}`, l }))).find((x) => x.k === key)!;
    return { courseId: c.id, lessonKey: key, facts: { reason: 'continue', course: c.title, lesson: lesson.l.title, minutes: lesson.l.minutes } };
  }
  return undefined;
}

const courseFact = (c: Course) => ({
  title: c.title,
  availability: isCourseComingSoon(c) ? 'coming soon; enrolment is not open' : 'available',
  level: c.level,
  weeks: c.durationWeeks,
  priceNaira: c.priceNaira,
  free: c.priceNaira === 0,
  certificate: c.certificate,
  rating: c.rating,
});

async function conversationFor(userId: string, id: string | undefined, mode: string, courseId?: string | null, lessonKey?: string | null) {
  const d = await db();
  if (id) {
    const [row] = await d.select({ id: schema.tutorConversations.id }).from(schema.tutorConversations).where(and(eq(schema.tutorConversations.id, id), eq(schema.tutorConversations.userId, userId)));
    if (row) return row.id;
  }
  const [row] = await d.insert(schema.tutorConversations).values({ userId, mode, courseId: courseId ?? null, lessonKey: lessonKey ?? null }).returning({ id: schema.tutorConversations.id });
  return row.id;
}

export async function recentMessages(conversationId: string, limit = 8) {
  const d = await db();
  const rows = await d
    .select({ role: schema.tutorMessages.role, content: schema.tutorMessages.content })
    .from(schema.tutorMessages)
    .where(eq(schema.tutorMessages.conversationId, conversationId))
    .orderBy(desc(schema.tutorMessages.createdAt))
    .limit(limit);
  return rows.reverse().map((r) => ({ role: r.role as 'user' | 'assistant', content: r.content }));
}

export async function saveExchange(conversationId: string, user: string, reply: string, extra: { cards?: unknown; provider?: string; model?: string } = {}) {
  const d = await db();
  await d.insert(schema.tutorMessages).values([
    { conversationId, role: 'user', content: user },
    { conversationId, role: 'assistant', content: reply, cards: extra.cards ?? null, provider: extra.provider, model: extra.model },
  ]);
  await d.update(schema.tutorConversations).set({ updatedAt: new Date() }).where(eq(schema.tutorConversations.id, conversationId));
}

export { conversationFor };

export async function answerAssistant(userId: string, input: z.infer<typeof assistantInput>): Promise<AssistantAnswer> {
  const { courses } = await getCatalog();
  const conversationId = await conversationFor(userId, input.conversationId, 'assistant');
  const history = await recentMessages(conversationId, 6);

  const routed = await generate({
    userId,
    feature: 'assistant.route',
    promptVersion: ASSISTANT_ROUTER.version,
    system: ASSISTANT_ROUTER.system,
    messages: [...history.slice(-4), { role: 'user', content: input.message }],
    schema: routerSchema,
    maxTokens: 200,
    temperature: 0,
  });
  const r = routed.data;

  let facts: Record<string, unknown>;
  let cards: Card[] = [];
  let suggestions: Suggestion[] = [];
  let grounded = true;
  const fallbacks = [input.currentCourseId, ...input.recentCourseIds];

  switch (r.intent) {
    case 'search': {
      const q: CourseQuery = {
        q: r.query ?? undefined,
        category: r.category ?? undefined,
        level: r.level ?? undefined,
        maxWeeks: r.maxWeeks ?? undefined,
        maxWeeksExclusive: r.maxWeeksExclusive ?? undefined,
        free: r.free ?? undefined,
        certificate: r.certificate ?? undefined,
        maxPriceNaira: r.maxPriceNaira ?? undefined,
        pageSize: 3,
      };
      let found = await searchCourses(q);
      // A keyword that matches nothing should not hide courses that satisfy every filter.
      if (!found.courses.length && q.q) found = await searchCourses({ ...q, q: undefined });
      facts = { request: q, relaxed: found.relaxed, matches: found.total, courses: found.courses.map(courseFact) };
      if (found.courses.length) cards = [{ type: 'courses', courseIds: found.courses.map((c) => c.id) }];
      suggestions = found.courses.length ? ['cost', 'free'] : ['free'];
      break;
    }
    case 'fee': {
      const c = resolveCourse(courses, r.courseRef, fallbacks);
      if (!c) {
        facts = { needCourse: true };
        suggestions = ['findData'];
        break;
      }
      const plan = !isCourseComingSoon(c) && c.priceNaira > 0 && c.instalmentsAvailable ? planFor(c.priceNaira * 100, 'instalments') : null;
      facts = {
        course: c.title,
        availability: isCourseComingSoon(c) ? 'coming soon; enrolment and payments are not open' : 'available',
        priceNaira: c.priceNaira,
        free: c.priceNaira === 0,
        extraCharges: 0,
        instalments: plan?.map((p) => ({ number: p.number, amountNaira: p.amountKobo / 100, due: p.dueAt.slice(0, 10) })) ?? null,
      };
      cards = [{ type: 'fee', courseId: c.id }];
      suggestions = ['next'];
      break;
    }
    case 'progress': {
      const state = await getLearnerState(userId, input.today);
      const c = r.courseRef ? resolveCourse(courses, r.courseRef, []) : undefined;
      if (c) {
        facts = { progress: [progressFacts(c, state)] };
        cards = state.enrolments[c.id] ? [{ type: 'progress', courseIds: [c.id] }] : [{ type: 'courses', courseIds: [c.id] }];
      } else {
        const ids = Object.keys(state.enrolments);
        const list = courses.filter((x) => ids.includes(x.id));
        facts = { progress: list.map((x) => progressFacts(x, state)), streakDays: state.streakDays, weeklyGoalHours: state.weeklyGoalHours, weeklyDoneHours: state.weeklyDoneHours };
        const active = list.filter((x) => state.enrolments[x.id].status === 'active').slice(0, 3);
        if (active.length) cards = [{ type: 'progress', courseIds: active.map((x) => x.id) }];
      }
      suggestions = ['next'];
      break;
    }
    case 'next': {
      const state = await getLearnerState(userId, input.today);
      const n = nextStep(courses, state);
      facts = n ? { next: n.facts } : { next: null, enrolledCourses: Object.keys(state.enrolments).length };
      if (n) cards = [{ type: 'next', courseId: n.courseId, lessonKey: n.lessonKey }];
      else suggestions = ['findData', 'free'];
      break;
    }
    case 'explain': {
      const scope = resolveCourse(courses, r.courseRef, [input.currentCourseId]);
      const passages = await retrieveLessonPassages(scope?.id ?? null, input.message, 3);
      const memory = await memoryForPrompt(userId);
      const tutor = await generate({
        userId,
        feature: 'assistant.explain',
        promptVersion: TUTOR.version,
        system: TUTOR.system({ language: input.language, practising: false, memory }),
        messages: [...history.slice(-4), { role: 'user', content: `COURSE MATERIAL:\n${JSON.stringify(passages)}\n\nQUESTION: ${input.message}` }],
        schema: z.object({ reply: z.string(), verified: z.boolean(), sources: z.array(z.string()).default([]) }).passthrough(),
        maxTokens: 500,
      });
      grounded = tutor.data.verified && passages.length > 0;
      await saveExchange(conversationId, input.message, tutor.data.reply, { provider: tutor.provider, model: tutor.model });
      const sourceCourse = passages.find((p) => tutor.data.sources.includes(p.lessonKey));
      return {
        text: tutor.data.reply,
        cards: sourceCourse ? [{ type: 'next', courseId: sourceCourse.courseId, lessonKey: sourceCourse.lessonKey }] : [],
        suggestions: ['findData'],
        conversationId,
        grounded,
        provider: tutor.provider,
      };
    }
    case 'app': {
      // How to use Lumen: answered only from the app guide, with a button to the page that does it.
      const help = await generate({
        userId,
        feature: 'assistant.app',
        promptVersion: ASSISTANT_APP_HELP.version,
        system: ASSISTANT_APP_HELP.system(input.language, APP_PAGES),
        messages: [...history.slice(-4), { role: 'user', content: `GUIDE: ${JSON.stringify(appGuide({ email: Boolean(env().RESEND_API_KEY) }))}\n\nQUESTION: ${input.message}` }],
        schema: z.object({ reply: z.string().min(1), path: z.string().nullable().optional() }),
        maxTokens: 300,
        temperature: 0.2,
      });
      const path = APP_PAGES.find((p) => p === help.data.path);
      const pageCards: Card[] = path ? [{ type: 'page', path }] : [];
      await saveExchange(conversationId, input.message, help.data.reply, { cards: pageCards, provider: help.provider, model: help.model });
      return { text: help.data.reply, cards: pageCards, suggestions: [], conversationId, grounded: true, provider: help.provider };
    }
    case 'other': {
      // Anything beyond Lumen: a general answer, labelled in the UI as not from Lumen's records.
      const general = await generate({
        userId,
        feature: 'assistant.general',
        promptVersion: ASSISTANT_GENERAL.version,
        system: ASSISTANT_GENERAL.system(input.language),
        messages: [...history.slice(-6), { role: 'user', content: input.message }],
        maxTokens: 450,
        temperature: 0.5,
      });
      const text = general.data.trim();
      await saveExchange(conversationId, input.message, text, { provider: general.provider, model: general.model });
      return { text, cards: [], suggestions: ['findData', 'next'], conversationId, grounded: false, provider: general.provider };
    }
    case 'human':
      // Lumen has no human advisors: say so plainly and offer what the assistant can do.
      facts = { humanAdvisors: false, assistantCanHelpWith: ['finding courses', 'fees and instalments', 'your progress', 'what to do next', 'how to use Lumen', 'general questions'] };
      suggestions = ['findData', 'progress', 'next'];
      break;
    case 'greeting':
    case 'thanks':
      facts = { smallTalk: r.intent };
      suggestions = ['findData', 'progress', 'next'];
      break;
  }

  const reply = await generate({
    userId,
    feature: `assistant.reply.${r.intent}`,
    promptVersion: ASSISTANT_REPLY.version,
    system: ASSISTANT_REPLY.system(input.language),
    messages: [{ role: 'user', content: `LEARNER MESSAGE: ${input.message}\nFACTS: ${JSON.stringify(facts)}` }],
    maxTokens: 220,
    temperature: 0.4,
  });
  const text = reply.data.trim();
  await saveExchange(conversationId, input.message, text, { cards, provider: reply.provider, model: reply.model });
  return { text, cards, suggestions, conversationId, grounded, provider: reply.provider };
}

/** Conversation list/history for the signed-in learner only. */
export async function conversationHistory(userId: string, conversationId: string) {
  const d = await db();
  const [conv] = await d.select().from(schema.tutorConversations).where(and(eq(schema.tutorConversations.id, conversationId), eq(schema.tutorConversations.userId, userId)));
  if (!conv) return undefined;
  const messages = await d.select().from(schema.tutorMessages).where(eq(schema.tutorMessages.conversationId, conversationId)).orderBy(asc(schema.tutorMessages.createdAt));
  return { ...conv, messages };
}
