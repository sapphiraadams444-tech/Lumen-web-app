import { Hono } from 'hono';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '../db/client';
import { notFound, unauthorized } from '../lib/errors';
import { parseBody, parseWith, todayParam } from '../lib/http';
import { rateLimit } from '../lib/rateLimit';
import { requireUser, type AppEnv } from '../lib/session';
import { allLessonKeys, getCatalog, getLessonPackage, searchCourses } from '../services/catalog';
import { getLearnerState, listNotes } from '../services/learner';
import { clearMemory, getMemory } from '../services/memory';
import { enrolInCourse, paymentsMode, planFor } from '../services/payments';
import { aiConfigured } from '../ai';
import { env } from '../env';
import { DEMO_EMAIL, DEMO_PASSWORD, seedDemoLearner } from '../db/seed';
import { createSession } from '../lib/session';
import { applyOps, pushSchema } from '../services/sync';
import { destroySession } from '../lib/session';

export const learning = new Hono<AppEnv>()
  // ── What this deployment can do, so the UI shows honest labels instead of broken controls.
  .get('/config', (c) => {
    const e = env();
    const demo = e.SEED_DEMO === 'true';
    return c.json({
      demo: demo ? { email: DEMO_EMAIL, password: DEMO_PASSWORD } : null,
      ai: aiConfigured(),
      payments: paymentsMode(),
      email: Boolean(e.RESEND_API_KEY),
    });
  })
  // Demo deployments only: restore the demo learner to its starting point.
  .post('/me/reset-demo', async (c) => {
    const user = requireUser(c);
    if (env().SEED_DEMO !== 'true' || user.email !== DEMO_EMAIL) throw notFound('route');
    await rateLimit(`reset-demo:${user.id}`, 10, 3600);
    const id = await seedDemoLearner(true);
    await createSession(c, id);
    return c.json({ ok: true });
  })
  // ── Catalogue: public, cacheable, ETag so a revalidation on 3G costs ~200 bytes.
  .get('/catalog', async (c) => {
    const cat = await getCatalog();
    const etag = `"${cat.version}"`;
    c.header('ETag', etag);
    c.header('Cache-Control', 'public, max-age=0, must-revalidate');
    if (c.req.header('if-none-match') === etag) return c.body(null, 304);
    return c.json({ version: cat.version, courses: cat.courses });
  })
  .get('/courses', async (c) => {
    const q = parseWith(
      z.object({
        q: z.string().max(200).optional(),
        category: z.string().max(40).optional(),
        level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
        maxWeeks: z.coerce.number().int().positive().optional(),
        free: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
        certificate: z.enum(['true']).transform(() => true).optional(),
        sort: z.enum(['relevance', 'popular', 'newest', 'price-asc', 'price-desc', 'shortest', 'rating']).optional(),
        page: z.coerce.number().int().positive().max(1000).optional(),
        pageSize: z.coerce.number().int().positive().max(50).optional(),
      }),
      c.req.query(),
    );
    return c.json(await searchCourses(q));
  })
  .get('/courses/:id', async (c) => {
    const course = (await getCatalog()).courses.find((x) => x.id === c.req.param('id'));
    if (!course) throw notFound('course');
    return c.json({ course, instalmentPlan: course.instalmentsAvailable ? planFor(course.priceNaira * 100, 'instalments') : null });
  })

  // ── Lesson packages: enrolled learners, plus a free preview of each course's first lesson.
  .get('/lessons/:courseId/:moduleId/:lessonId', async (c) => {
    const { courseId, moduleId, lessonId } = c.req.param();
    const key = `${moduleId}/${lessonId}`;
    const course = (await getCatalog()).courses.find((x) => x.id === courseId);
    if (!course) throw notFound('lesson');
    const isPreview = allLessonKeys(course)[0] === key;
    const user = c.get('user');
    if (!isPreview) {
      if (!user) throw unauthorized();
      if (user.role !== 'admin') {
        const d = await db();
        const [e] = await d
          .select({ status: schema.enrollments.status })
          .from(schema.enrollments)
          .where(and(eq(schema.enrollments.userId, user.id), eq(schema.enrollments.courseId, courseId)));
        if (!e || e.status === 'pending_payment' || e.status === 'cancelled') return c.json({ error: { code: 'not_enrolled', message: 'Enrol to open this lesson.' } }, 403);
      }
    }
    const found = await getLessonPackage(courseId, key);
    if (!found) throw notFound('lesson');
    c.header('Cache-Control', 'private, max-age=0, must-revalidate');
    return c.json(found.pkg);
  })

  // ── The signed-in learner.
  .get('/me/state', async (c) => {
    const user = requireUser(c);
    return c.json(await getLearnerState(user.id, todayParam(c)));
  })
  .patch('/me/profile', async (c) => {
    const user = requireUser(c);
    await rateLimit(`profile:${user.id}`, 30, 60);
    const body = await parseBody(
      c,
      z.object({
        name: z.string().trim().min(1).max(40).optional(),
        language: z.enum(['en', 'ha', 'yo', 'ig']).optional(),
        aiPersonalisation: z.boolean().optional(),
      }),
    );
    const d = await db();
    await d
      .update(schema.profiles)
      .set({ ...(body.name ? { displayName: body.name } : {}), ...(body.language ? { language: body.language } : {}), ...(body.aiPersonalisation !== undefined ? { aiPersonalisation: body.aiPersonalisation } : {}) })
      .where(eq(schema.profiles.userId, user.id));
    return c.json({ ok: true });
  })
  .get('/me/memory', async (c) => c.json(await getMemory(requireUser(c).id)))
  .delete('/me/memory', async (c) => {
    const user = requireUser(c);
    await rateLimit(`memory-clear:${user.id}`, 10, 60);
    await clearMemory(user.id);
    return c.json({ ok: true });
  })
  /** Privacy: everything Lumen stores about the learner, as JSON. */
  .get('/me/export', async (c) => {
    const user = requireUser(c);
    const d = await db();
    const [state, notes, memory, conversations, payments] = await Promise.all([
      getLearnerState(user.id, todayParam(c)),
      listNotes(user.id),
      getMemory(user.id),
      d.select().from(schema.tutorConversations).where(eq(schema.tutorConversations.userId, user.id)),
      d.select().from(schema.payments).where(eq(schema.payments.userId, user.id)),
    ]);
    c.header('Content-Disposition', 'attachment; filename="lumen-my-data.json"');
    return c.json({ exportedAt: new Date().toISOString(), state, notes, memory, conversations, payments });
  })
  /** Privacy: delete the account and everything owned by it (cascades). */
  .delete('/me', async (c) => {
    const user = requireUser(c);
    await rateLimit(`delete-account:${user.id}`, 5, 3600);
    const body = await parseBody(c, z.object({ confirm: z.literal('DELETE') }));
    void body;
    const d = await db();
    await destroySession(c);
    await d.delete(schema.users).where(eq(schema.users.id, user.id));
    return c.json({ ok: true });
  })

  // ── Offline sync.
  .post('/sync/push', async (c) => {
    const user = requireUser(c);
    await rateLimit(`sync:${user.id}`, 120, 60);
    const { ops } = await parseBody(c, pushSchema);
    const results = await applyOps(user.id, ops);
    return c.json({ results, serverTime: new Date().toISOString() });
  })
  .get('/notes', async (c) => c.json({ notes: await listNotes(requireUser(c).id) }))
  .get('/sim/:kind', async (c) => {
    const user = requireUser(c);
    const d = await db();
    const rows = await d
      .select()
      .from(schema.simulationSessions)
      .where(and(eq(schema.simulationSessions.userId, user.id), eq(schema.simulationSessions.kind, c.req.param('kind'))));
    return c.json({ sessions: rows.map((r) => ({ id: r.id, refKey: r.refKey, state: r.state, status: r.status, updatedAt: r.clientUpdatedAt.toISOString() })) });
  })

  // ── Enrolment (paid courses need the network; free courses can also enrol offline via sync).
  .post('/enrolments', async (c) => {
    const user = requireUser(c);
    await rateLimit(`enrol:${user.id}`, 20, 60);
    const body = await parseBody(
      c,
      z.object({
        courseId: z.string().max(80),
        method: z.enum(['free', 'card', 'transfer', 'instalments']),
        idempotencyKey: z.string().uuid(),
        testOutcome: z.literal('decline').optional(),
      }),
    );
    return c.json(await enrolInCourse(user.id, body));
  })

  // ── Certificates: public verification by id (shareable link). No email or private data.
  .get('/certificates/:id', async (c) => {
    const d = await db();
    const [row] = await d
      .select({ id: schema.certificates.id, name: schema.certificates.recipientName, issuedAt: schema.certificates.issuedAt, courseId: schema.certificates.courseId, title: schema.courses.title })
      .from(schema.certificates)
      .innerJoin(schema.courses, eq(schema.courses.id, schema.certificates.courseId))
      .where(and(eq(schema.certificates.id, c.req.param('id').toUpperCase()), isNull(schema.certificates.revokedAt)));
    if (!row) throw notFound('certificate');
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ valid: true, id: row.id, recipientName: row.name, courseId: row.courseId, courseTitle: row.title, issuedAt: row.issuedAt.toISOString() });
  })
  .get('/worlds', async (c) => {
    const d = await db();
    const rows = await d.select({ id: schema.learningWorlds.id, title: schema.learningWorlds.title, subject: schema.learningWorlds.subject, summary: schema.learningWorlds.summary, status: schema.learningWorlds.status }).from(schema.learningWorlds);
    return c.json({ worlds: rows });
  });
