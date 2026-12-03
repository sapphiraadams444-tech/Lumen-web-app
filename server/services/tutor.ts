import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '../db/client';
import { generate } from '../ai';
import { PATH_PLANNER, STUDIO_HINT, STUDIO_RECOGNISE, TEACH_BACK, TUTOR, WORLD_SUPERVISOR } from '../ai/prompts';
import { getCatalog, relevance, retrieveLessonPassages } from './catalog';
import { memoryForPrompt, recordEvidence, recordObservation } from './memory';
import { conversationFor, recentMessages, saveExchange } from './assistant';
import { getLearnerState } from './learner';
import { HttpError } from '../lib/errors';

const lang = z.enum(['en', 'ha', 'yo', 'ig']).default('en');

// ─── Tutor ───────────────────────────────────────────────────────────────────

export const tutorInput = z.object({
  message: z.string().trim().min(1).max(2000),
  courseId: z.string().max(80).nullable().default(null),
  lessonKey: z.string().max(80).nullable().default(null),
  practising: z.boolean().default(false),
  conversationId: z.string().uuid().optional(),
  language: lang,
});

const tutorOut = z.object({
  reply: z.string(),
  verified: z.boolean().default(false),
  sources: z.array(z.string()).default([]),
  hintLevel: z.number().int().min(0).max(3).default(0),
  observations: z.array(z.object({ code: z.string().max(60), detail: z.string().max(200) })).default([]),
  suggestedLessonKeys: z.array(z.string()).default([]),
});

export async function tutorReply(userId: string, input: z.infer<typeof tutorInput>) {
  const conversationId = await conversationFor(userId, input.conversationId, 'tutor', input.courseId, input.lessonKey);
  const [history, passages, memory] = await Promise.all([
    recentMessages(conversationId, 10),
    retrieveLessonPassages(input.courseId, input.message, 4),
    memoryForPrompt(userId),
  ]);
  const res = await generate({
    userId,
    feature: 'tutor.reply',
    promptVersion: TUTOR.version,
    system: TUTOR.system({ language: input.language, practising: input.practising, memory }),
    messages: [...history, { role: 'user', content: `COURSE MATERIAL:\n${JSON.stringify(passages)}\n\nLEARNER: ${input.message}` }],
    schema: tutorOut,
    maxTokens: 700,
  });
  const { courses } = await getCatalog();
  const course = courses.find((c) => c.id === input.courseId);
  const validKeys = new Set(course?.modules.flatMap((m) => m.lessons.map((l) => `${m.id}/${l.id}`)) ?? []);
  const passageKeys = new Set(passages.map((p) => p.lessonKey));
  // Only keep citations that point at real retrieved lessons; "verified" requires at least one.
  const sources = res.data.sources.filter((s) => passageKeys.has(s));
  const d = await db();
  for (const o of res.data.observations.slice(0, 3)) {
    await recordObservation(d, userId, { skill: input.courseId ?? 'general', kind: 'misconception', code: o.code.toLowerCase().replace(/[^a-z0-9_]/g, '_'), detail: o.detail });
  }
  await saveExchange(conversationId, input.message, res.data.reply, { provider: res.provider, model: res.model });
  return {
    conversationId,
    reply: res.data.reply,
    verified: res.data.verified && sources.length > 0,
    sources,
    hintLevel: res.data.hintLevel,
    suggestedLessonKeys: res.data.suggestedLessonKeys.filter((k) => validKeys.has(k)),
  };
}

// ─── Teach It Back ───────────────────────────────────────────────────────────

export const teachBackInput = z.object({
  concept: z.string().trim().min(2).max(200),
  message: z.string().trim().min(1).max(2000),
  courseId: z.string().max(80).nullable().default(null),
  conversationId: z.string().uuid().optional(),
  language: lang,
});

const teachOut = z.object({
  reply: z.string(),
  understanding: z.number().min(0).max(1),
  correct: z.array(z.string()).default([]),
  gaps: z.array(z.string()).default([]),
  misconceptions: z.array(z.object({ code: z.string().max(60), detail: z.string().max(200) })).default([]),
});

export async function teachBack(userId: string, input: z.infer<typeof teachBackInput>) {
  const conversationId = await conversationFor(userId, input.conversationId, 'teach_back', input.courseId, null);
  const history = await recentMessages(conversationId, 10);
  const res = await generate({
    userId,
    feature: 'teach_back',
    promptVersion: TEACH_BACK.version,
    system: TEACH_BACK.system(input.language),
    messages: [...history, { role: 'user', content: `CONCEPT BEING TAUGHT: ${input.concept}\nTEACHER SAYS: ${input.message}` }],
    schema: teachOut,
    maxTokens: 500,
    temperature: 0.5,
  });
  const d = await db();
  const skill = `concept:${input.concept.toLowerCase().slice(0, 80)}`;
  await recordEvidence(d, userId, { skill, value: res.data.understanding, weight: 0.25 });
  for (const m of res.data.misconceptions.slice(0, 3)) {
    await recordObservation(d, userId, { skill, kind: 'misconception', code: m.code.toLowerCase().replace(/[^a-z0-9_]/g, '_'), detail: m.detail });
  }
  await saveExchange(conversationId, input.message, res.data.reply, { provider: res.provider, model: res.model });
  return { conversationId, ...res.data };
}

// ─── Learning paths ──────────────────────────────────────────────────────────

export const pathInput = z.object({ goal: z.string().trim().min(8).max(600), language: lang, today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

const plannerOut = z.object({
  objective: z.string(),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  concepts: z.array(z.object({ name: z.string(), search: z.string(), why: z.string() })).min(1).max(8),
  supplements: z.array(z.object({ title: z.string(), why: z.string() })).max(3).default([]),
});

/**
 * Goal → ordered roadmap. The model only names concepts; each concept is matched to a REAL
 * published course by Lumen's search. Concepts without a course become clearly-labelled
 * "supplement" items, never fake course references. Works without AI using keyword matching.
 */
export async function createLearningPath(userId: string, input: z.infer<typeof pathInput>, useAi: boolean) {
  const { courses } = await getCatalog();
  const state = await getLearnerState(userId, input.today);
  let plan: z.infer<typeof plannerOut>;
  let source: 'ai' | 'rules' = 'rules';
  if (useAi) {
    try {
      const res = await generate({ userId, feature: 'learning_path', promptVersion: PATH_PLANNER.version, system: PATH_PLANNER.system, messages: [{ role: 'user', content: input.goal }], schema: plannerOut, maxTokens: 700 });
      plan = res.data;
      source = 'ai';
    } catch (err) {
      if (err instanceof HttpError && err.code === 'ai_daily_limit') throw err;
      plan = rulesPlan(input.goal);
    }
  } else plan = rulesPlan(input.goal);

  const used = new Set<string>();
  const items: Array<{ kind: 'course' | 'supplement'; courseId: string | null; title: string; reason: string; status: 'done' | 'in_progress' | 'todo' }> = [];
  for (const concept of plan.concepts) {
    const match = courses
      .filter((c) => !used.has(c.id))
      .map((c) => ({ c, s: relevance(c, `${concept.search} ${concept.name}`) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)[0]?.c;
    if (match) {
      used.add(match.id);
      const e = state.enrolments[match.id];
      items.push({
        kind: 'course',
        courseId: match.id,
        title: match.title,
        reason: concept.why,
        status: e?.status === 'completed' ? 'done' : e ? 'in_progress' : 'todo',
      });
    } else {
      items.push({ kind: 'supplement', courseId: null, title: concept.name, reason: `${concept.why} (No Lumen course covers this yet: study guidance only.)`, status: 'todo' });
    }
  }
  for (const s of plan.supplements) items.push({ kind: 'supplement', courseId: null, title: s.title, reason: s.why, status: 'todo' });

  const d = await db();
  const pathId = await d.transaction(async (tx) => {
    const [p] = await tx.insert(schema.learningPaths).values({ userId, goal: input.goal, summary: plan.objective, source }).returning({ id: schema.learningPaths.id });
    if (items.length)
      await tx.insert(schema.learningPathItems).values(items.map((it, i) => ({ pathId: p.id, position: i, courseId: it.courseId, kind: it.kind, title: it.title, reason: it.reason })));
    return p.id;
  });
  return { id: pathId, goal: input.goal, objective: plan.objective, source, items };
}

/** Offline-capable fallback: prerequisites from a small concept map + keyword matching. */
function rulesPlan(goal: string): z.infer<typeof plannerOut> {
  const g = goal.toLowerCase();
  const concepts: Array<{ name: string; search: string; why: string }> = [];
  const add = (name: string, search: string, why: string) => concepts.push({ name, search, why });
  if (/machine learning|\bml\b|\bai\b|data science|\bdata\b/.test(g)) {
    add('Working with data', 'data analysis spreadsheet', 'Data work starts with cleaning and understanding a dataset.');
    add('Programming in Python', 'python programming', 'Most data and ML work is done in Python.');
    add('Querying data', 'sql data', 'Real datasets live in databases.');
  }
  if (/\b(calculus|maths?|mathematics)\b/.test(g)) add('Calculus foundations', 'calculus derivatives', 'Derivatives explain how models learn (gradients).');
  if (/\b(arduino|electronics?|embedded|robots?|robotics|engineering|iot|sensors?|circuits?)\b/.test(g)) add('Electronics with Arduino', 'arduino electronics', 'Build and program real circuits step by step.');
  if (/\b(design|ui|ux)\b/.test(g)) add('Interface design', 'design ui', 'Learn layout, colour and usability.');
  if (/\b(business|startup|marketing)\b/.test(g)) add('Running a small business', 'business marketing', 'Turn the skill into income.');
  if (/\b(jobs?|cv|career|interviews?)\b/.test(g)) add('Getting hired', 'cv interview', 'Show employers what you can do.');
  if (!concepts.length) add(goal.slice(0, 60), goal, 'Closest match to your goal.');
  return { objective: goal.slice(0, 200), level: 'beginner', concepts, supplements: [] };
}

export async function listPaths(userId: string) {
  const d = await db();
  const paths = await d.select().from(schema.learningPaths).where(eq(schema.learningPaths.userId, userId)).orderBy(desc(schema.learningPaths.createdAt)).limit(10);
  const out = [];
  for (const p of paths) {
    const items = await d.select().from(schema.learningPathItems).where(eq(schema.learningPathItems.pathId, p.id)).orderBy(asc(schema.learningPathItems.position));
    out.push({ id: p.id, goal: p.goal, objective: p.summary, source: p.source, createdAt: p.createdAt.toISOString(), items: items.map((i) => ({ kind: i.kind, courseId: i.courseId, title: i.title, reason: i.reason })) });
  }
  return out;
}

export async function deletePath(userId: string, id: string) {
  const d = await db();
  await d.delete(schema.learningPaths).where(and(eq(schema.learningPaths.id, id), eq(schema.learningPaths.userId, userId)));
}

// ─── Live Learning Studio (cloud parts) ──────────────────────────────────────

export const recogniseInput = z.object({
  image: z
    .string()
    .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/)
    .max(1_500_000),
});

export async function recogniseHandwriting(userId: string, input: z.infer<typeof recogniseInput>) {
  const [, mime, data] = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(input.image)!;
  const res = await generate({
    userId,
    feature: 'studio.recognise',
    promptVersion: STUDIO_RECOGNISE.version,
    system: STUDIO_RECOGNISE.system,
    messages: [{ role: 'user', content: 'Transcribe each ruled row of working.' }],
    image: { mimeType: mime as 'image/png', data },
    schema: z.object({ lines: z.array(z.object({ row: z.number().int().min(1).max(30), expr: z.string().max(200) })).max(30) }),
    maxTokens: 500,
    temperature: 0,
  });
  return { lines: res.data.lines, provider: res.provider };
}

export const hintInput = z.object({
  exercise: z.string().max(400),
  lines: z.array(z.string().max(200)).max(30),
  firstErrorIndex: z.number().int().min(0),
  errorKind: z.string().max(60),
  hintLevel: z.number().int().min(1).max(3),
  language: lang,
});

export async function studioHint(userId: string, input: z.infer<typeof hintInput>) {
  const res = await generate({
    userId,
    feature: 'studio.hint',
    promptVersion: STUDIO_HINT.version,
    system: STUDIO_HINT.system(input.language),
    messages: [
      {
        role: 'user',
        content: JSON.stringify({
          exercise: input.exercise,
          working: input.lines.map((l, i) => `${i + 1}: ${l}`),
          firstWrongStep: input.firstErrorIndex + 1,
          checkerDiagnosis: input.errorKind,
          hintStrength: ['', 'gentle nudge', 'name the rule', 'point at the exact term'][input.hintLevel],
        }),
      },
    ],
    schema: z.object({ hint: z.string(), rule: z.string().default('') }),
    maxTokens: 220,
  });
  return res.data;
}

export const worldInput = z.object({
  worldId: z.string().max(80),
  stage: z.string().max(80),
  decision: z.string().max(1000),
  simulation: z.record(z.string(), z.unknown()),
  language: lang,
});

export async function worldSupervisor(userId: string, input: z.infer<typeof worldInput>) {
  const res = await generate({
    userId,
    feature: 'world.supervisor',
    promptVersion: WORLD_SUPERVISOR.version,
    system: WORLD_SUPERVISOR.system(input.language),
    messages: [{ role: 'user', content: JSON.stringify(input) }],
    schema: z.object({ message: z.string() }),
    maxTokens: 250,
  });
  return res.data;
}
