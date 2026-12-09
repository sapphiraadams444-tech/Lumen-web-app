import { Hono } from 'hono';
import { and, asc, desc, eq, ilike, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '../db/client';
import { usageSummary } from '../ai';
import { notFound, badRequest } from '../lib/errors';
import { parseBody, parseWith } from '../lib/http';
import { requireAdmin, type AppEnv } from '../lib/session';
import { getCatalog, invalidateCatalog } from '../services/catalog';
import { log } from '../lib/log';
import { rateLimit } from '../lib/rateLimit';

/**
 * Course and user management. Every handler calls requireAdmin (server-side role check);
 * the admin screen in the client is only a convenience.
 */

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).min(3).max(80);
const courseFields = z.object({
  title: z.string().trim().min(3).max(140),
  summary: z.string().trim().min(10).max(300),
  categoryId: z.string().max(40),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  durationWeeks: z.number().int().min(1).max(104),
  totalHours: z.number().min(0.5).max(500),
  priceNaira: z.number().int().min(0).max(5_000_000),
  instalmentsAvailable: z.boolean(),
  certificateAvailable: z.boolean(),
  certificateMinQuizPercent: z.number().int().min(0).max(100).nullable(),
  objectives: z.array(z.string().trim().min(3).max(200)).min(1).max(10),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  availableLanguages: z.array(z.enum(['en', 'ha', 'yo', 'ig'])).min(1),
  popularThisWeek: z.boolean(),
  instructor: z.object({ name: z.string().trim().min(2).max(80), title: z.string().max(120), bio: z.string().max(600) }),
});

const outline = z.object({
  modules: z
    .array(
      z.object({
        key: z.string().regex(/^m\d+$/),
        week: z.number().int().min(1).max(104),
        title: z.string().trim().min(2).max(140),
        lessons: z
          .array(
            z.object({
              id: z.string().regex(/^w\d+l\d+$/),
              title: z.string().trim().min(2).max(160),
              minutes: z.number().int().min(1).max(240),
              type: z.enum(['video', 'reading', 'quiz', 'practice']),
              sizeMb: z.number().min(0).max(2000),
              audioSizeMb: z.number().min(0).max(500).nullable().optional(),
            }),
          )
          .min(1)
          .max(40),
      }),
    )
    .min(1)
    .max(52),
});

async function upsertInstructor(tx: Parameters<Parameters<Awaited<ReturnType<typeof db>>['transaction']>[0]>[0], i: { name: string; title: string; bio: string }) {
  const [found] = await tx.select({ id: schema.instructors.id }).from(schema.instructors).where(eq(schema.instructors.name, i.name));
  if (found) {
    await tx.update(schema.instructors).set(i).where(eq(schema.instructors.id, found.id));
    return found.id;
  }
  const [row] = await tx.insert(schema.instructors).values(i).returning({ id: schema.instructors.id });
  return row.id;
}

export const admin = new Hono<AppEnv>()
  .use(async (c, next) => {
    const user = requireAdmin(c);
    // Admin edits: generous, but a runaway script or stolen admin session can't hammer the database.
    if (c.req.method !== 'GET') await rateLimit(`admin:${user.id}`, 60, 60);
    await next();
  })
  .get('/courses', async (c) => {
    const cat = await getCatalog({ includeDrafts: true });
    const d = await db();
    const status = await d.select({ id: schema.courses.id, status: schema.courses.status }).from(schema.courses);
    const enrolCounts = await d.select({ courseId: schema.enrollments.courseId, n: sql<number>`count(*)::int` }).from(schema.enrollments).groupBy(schema.enrollments.courseId);
    return c.json({
      courses: cat.courses.map((co) => ({
        ...co,
        status: status.find((s) => s.id === co.id)?.status ?? 'draft',
        enrolments: enrolCounts.find((e) => e.courseId === co.id)?.n ?? 0,
      })),
    });
  })
  .post('/courses', async (c) => {
    const body = await parseBody(c, courseFields.extend({ id: slug }));
    const d = await db();
    const [exists] = await d.select({ id: schema.courses.id }).from(schema.courses).where(eq(schema.courses.id, body.id));
    if (exists) throw badRequest('slug_taken', 'A course with this id already exists.');
    await d.transaction(async (tx) => {
      const instructorId = await upsertInstructor(tx, body.instructor);
      const { priceNaira, instructor, ...rest } = body;
      void instructor;
      await tx.insert(schema.courses).values({ ...rest, priceKobo: priceNaira * 100, instructorId, status: 'draft' });
    });
    invalidateCatalog();
    log.info('admin.course_created', { courseId: body.id, by: c.get('user')!.id });
    return c.json({ ok: true, id: body.id }, 201);
  })
  .patch('/courses/:id', async (c) => {
    const id = c.req.param('id');
    const body = await parseBody(c, courseFields.partial().extend({ status: z.enum(['draft', 'published', 'archived']).optional() }));
    const d = await db();
    const [existing] = await d.select().from(schema.courses).where(eq(schema.courses.id, id));
    if (!existing) throw notFound('course');
    await d.transaction(async (tx) => {
      const { priceNaira, instructor, status, ...rest } = body;
      const set: Partial<typeof schema.courses.$inferInsert> = { ...rest };
      if (priceNaira !== undefined) set.priceKobo = priceNaira * 100;
      if (instructor) set.instructorId = await upsertInstructor(tx, instructor);
      if (status) {
        if (status === 'published') {
          const [n] = await tx.select({ n: sql<number>`count(*)::int` }).from(schema.lessons).where(eq(schema.lessons.courseId, id));
          if (!n?.n) throw badRequest('no_lessons', 'Add at least one lesson before publishing.');
          set.publishedAt = existing.publishedAt ?? new Date();
        }
        set.status = status;
      }
      await tx.update(schema.courses).set(set).where(eq(schema.courses.id, id));
    });
    invalidateCatalog();
    return c.json({ ok: true });
  })
  /** Replace a course's module/lesson outline. Existing lessons (matched by key) keep their content and learners' progress. */
  .put('/courses/:id/outline', async (c) => {
    const id = c.req.param('id');
    const body = await parseBody(c, outline);
    const d = await db();
    const [course] = await d.select({ id: schema.courses.id }).from(schema.courses).where(eq(schema.courses.id, id));
    if (!course) throw notFound('course');
    await d.transaction(async (tx) => {
      const keepKeys = new Set(body.modules.flatMap((m) => m.lessons.map((l) => `${m.key}/${l.id}`)));
      const existing = await tx.select({ id: schema.lessons.id, key: schema.lessons.key }).from(schema.lessons).where(eq(schema.lessons.courseId, id));
      const removed = existing.filter((l) => !keepKeys.has(l.key));
      if (removed.length) {
        const [progress] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(schema.lessonProgress)
          .where(sql`${schema.lessonProgress.lessonId} in (${sql.join(removed.map((r) => sql`${r.id}`), sql`, `)})`);
        if (progress?.n) throw badRequest('lesson_has_progress', 'Some removed lessons already have learner progress. Archive the course or keep those lessons.');
        for (const r of removed) await tx.delete(schema.lessons).where(eq(schema.lessons.id, r.id));
      }
      let position = 0;
      for (const [mi, m] of body.modules.entries()) {
        const [mod] = await tx
          .insert(schema.courseModules)
          .values({ courseId: id, key: m.key, week: m.week, title: m.title, position: mi })
          .onConflictDoUpdate({ target: [schema.courseModules.courseId, schema.courseModules.key], set: { week: m.week, title: m.title, position: mi } })
          .returning({ id: schema.courseModules.id });
        for (const l of m.lessons) {
          await tx
            .insert(schema.lessons)
            .values({ courseId: id, moduleId: mod.id, key: `${m.key}/${l.id}`, title: l.title, minutes: l.minutes, type: l.type, sizeMb: l.sizeMb, audioSizeMb: l.audioSizeMb ?? null, position: position++ })
            .onConflictDoUpdate({
              target: [schema.lessons.courseId, schema.lessons.key],
              set: { moduleId: mod.id, title: l.title, minutes: l.minutes, type: l.type, sizeMb: l.sizeMb, audioSizeMb: l.audioSizeMb ?? null, position: position - 1 },
            });
        }
      }
      const moduleKeys = body.modules.map((m) => m.key);
      await tx.delete(schema.courseModules).where(and(eq(schema.courseModules.courseId, id), sql`${schema.courseModules.key} not in (${sql.join(moduleKeys.map((k) => sql`${k}`), sql`, `)})`));
    });
    invalidateCatalog();
    return c.json({ ok: true });
  })
  .get('/lessons/:courseId/:moduleId/:lessonId', async (c) => {
    const { courseId, moduleId, lessonId } = c.req.param();
    const d = await db();
    const [row] = await d.select().from(schema.lessons).where(and(eq(schema.lessons.courseId, courseId), eq(schema.lessons.key, `${moduleId}/${lessonId}`)));
    if (!row) throw notFound('lesson');
    return c.json({ key: row.key, title: row.title, content: row.content, contentVersion: row.contentVersion, mediaUrl: row.mediaUrl, worksOffline: row.worksOffline, requiresHardware: row.requiresHardware });
  })
  /** Update a lesson body (lesson package JSON). Bumps contentVersion so downloaded copies refresh. */
  .put('/lessons/:courseId/:moduleId/:lessonId', async (c) => {
    const { courseId, moduleId, lessonId } = c.req.param();
    const body = await parseBody(
      c,
      z.object({
        content: z.record(z.string(), z.unknown()).refine((v) => JSON.stringify(v).length < 400_000, 'content_too_large'),
        mediaUrl: z.string().url().startsWith('https://').nullable().optional(),
        worksOffline: z.boolean().optional(),
        requiresHardware: z.boolean().optional(),
      }),
    );
    const d = await db();
    const updated = await d
      .update(schema.lessons)
      .set({ content: body.content, contentVersion: sql`${schema.lessons.contentVersion} + 1`, ...(body.mediaUrl !== undefined ? { mediaUrl: body.mediaUrl } : {}), ...(body.worksOffline !== undefined ? { worksOffline: body.worksOffline } : {}), ...(body.requiresHardware !== undefined ? { requiresHardware: body.requiresHardware } : {}) })
      .where(and(eq(schema.lessons.courseId, courseId), eq(schema.lessons.key, `${moduleId}/${lessonId}`)))
      .returning({ v: schema.lessons.contentVersion });
    if (!updated.length) throw notFound('lesson');
    invalidateCatalog();
    return c.json({ ok: true, contentVersion: updated[0].v });
  })
  .get('/categories', async (c) => {
    const d = await db();
    return c.json({ categories: await d.select().from(schema.courseCategories).orderBy(asc(schema.courseCategories.position)) });
  })
  .get('/users', async (c) => {
    const { q, page } = parseWith(z.object({ q: z.string().max(100).optional(), page: z.coerce.number().int().positive().default(1) }), c.req.query());
    const d = await db();
    const rows = await d
      .select({ id: schema.users.id, email: schema.users.email, role: schema.users.role, name: schema.profiles.displayName, createdAt: schema.users.createdAt, disabledAt: schema.users.disabledAt })
      .from(schema.users)
      .innerJoin(schema.profiles, eq(schema.profiles.userId, schema.users.id))
      .where(q ? ilike(schema.users.email, `%${q.replace(/[%_]/g, '')}%`) : undefined)
      .orderBy(desc(schema.users.createdAt))
      .limit(50)
      .offset((page - 1) * 50);
    return c.json({ users: rows, page });
  })
  .patch('/users/:id', async (c) => {
    const body = await parseBody(c, z.object({ role: z.enum(['learner', 'admin']).optional(), disabled: z.boolean().optional() }));
    const id = z.string().uuid().parse(c.req.param('id'));
    if (id === c.get('user')!.id && (body.role === 'learner' || body.disabled)) throw badRequest('self_demote', 'You cannot remove your own admin access.');
    const d = await db();
    await d
      .update(schema.users)
      .set({ ...(body.role ? { role: body.role } : {}), ...(body.disabled !== undefined ? { disabledAt: body.disabled ? new Date() : null } : {}) })
      .where(eq(schema.users.id, id));
    if (body.disabled) await d.delete(schema.sessions).where(eq(schema.sessions.userId, id));
    log.info('admin.user_updated', { target: id, by: c.get('user')!.id, ...body });
    return c.json({ ok: true });
  })
  .get('/ai-usage', async (c) => c.json({ days: 7, rows: await usageSummary(7) }));
