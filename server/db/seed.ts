import { eq, sql } from 'drizzle-orm';
import { COURSES } from '../../src/data/courses';
import { generatedPackage } from '../../src/data/lessonContent';
import { ARDUINO_PACKAGES } from '../../src/data/arduino/content';
import { allLessons, firstLessonKeys } from '../../src/lib/progress';
import type { LessonPackage } from '../../src/shared/lessonPackage';
import { env } from '../env';
import { hashPassword } from '../lib/crypto';
import { log } from '../lib/log';
import { db, schema, type Tx } from './client';
import { invalidateCatalog } from '../services/catalog';

/**
 * Idempotent seed: safe to run on every deploy. Catalogue rows are upserted by id/key
 * (admin edits to lesson content are kept once content_version > 1); learner data is never touched,
 * except the demo learner when it does not exist yet.
 */

const CATEGORY_NAMES: Record<string, string> = {
  'tech-data': 'Tech & Data',
  design: 'Design',
  business: 'Business',
  communication: 'Communication',
  career: 'Career',
  finance: 'Finance',
  engineering: 'Engineering',
};

export const DEMO_EMAIL = 'amina.yusuf@example.com';
export const DEMO_PASSWORD = 'lumen-demo';

function packageFor(courseId: string, lessonKey: string): LessonPackage | undefined {
  return ARDUINO_PACKAGES[`${courseId}:${lessonKey}`];
}

export async function seedCatalogue() {
  const d = await db();
  await d.transaction(async (tx) => {
    for (const [i, [id, name]] of Object.entries(CATEGORY_NAMES).entries()) {
      await tx.insert(schema.courseCategories).values({ id, name, position: i }).onConflictDoUpdate({ target: schema.courseCategories.id, set: { name, position: i } });
    }
    for (const course of COURSES) {
      let [instructor] = await tx.select({ id: schema.instructors.id }).from(schema.instructors).where(eq(schema.instructors.name, course.instructor.name));
      if (!instructor) [instructor] = await tx.insert(schema.instructors).values(course.instructor).returning({ id: schema.instructors.id });
      const values = {
        id: course.id,
        title: course.title,
        summary: course.summary,
        categoryId: course.category,
        level: course.level,
        durationWeeks: course.durationWeeks,
        totalHours: course.totalHours,
        priceKobo: Math.round(course.priceNaira * 100),
        instalmentsAvailable: course.instalmentsAvailable,
        certificateAvailable: course.certificate,
        rating: course.rating,
        reviewCount: course.reviewCount,
        instructorId: instructor.id,
        objectives: course.objectives,
        availableLanguages: course.availableLanguages,
        tags: course.tags,
        popularThisWeek: course.popularThisWeek,
        status: 'published' as const,
        publishedAt: new Date(`${course.publishedAt}T08:00:00Z`),
      };
      const { id, ...update } = values;
      void id;
      await tx.insert(schema.courses).values(values).onConflictDoUpdate({ target: schema.courses.id, set: update });

      let position = 0;
      for (const [mi, m] of course.modules.entries()) {
        const [mod] = await tx
          .insert(schema.courseModules)
          .values({ courseId: course.id, key: m.id, week: m.week, title: m.title, position: mi })
          .onConflictDoUpdate({ target: [schema.courseModules.courseId, schema.courseModules.key], set: { week: m.week, title: m.title, position: mi } })
          .returning({ id: schema.courseModules.id });
        for (const l of m.lessons) {
          const key = `${m.id}/${l.id}`;
          const authored = packageFor(course.id, key);
          const pkg = authored ?? generatedPackage(course, m, l);
          const { courseId: _c, lessonKey: _k, contentVersion: _v, ...content } = pkg;
          void _c;
          void _k;
          void _v;
          await tx
            .insert(schema.lessons)
            .values({
              courseId: course.id,
              moduleId: mod.id,
              key,
              title: l.title,
              minutes: l.minutes,
              type: l.type,
              sizeMb: l.sizeMb,
              audioSizeMb: l.audioSizeMb ?? null,
              mediaUrl: pkg.mediaUrl ?? null,
              position: position++,
              content,
              worksOffline: pkg.capabilities.worksOffline,
              requiresHardware: (pkg.capabilities.needsHardware?.length ?? 0) > 0,
              contentVersion: pkg.contentVersion,
            })
            .onConflictDoUpdate({
              target: [schema.lessons.courseId, schema.lessons.key],
              set: {
                moduleId: mod.id,
                title: l.title,
                minutes: l.minutes,
                type: l.type,
                sizeMb: l.sizeMb,
                audioSizeMb: l.audioSizeMb ?? null,
                // Attach bundled media without overwriting a URL uploaded by an admin.
                mediaUrl: sql`case when ${schema.lessons.mediaUrl} is null or ${schema.lessons.mediaUrl} like '/media/lessons/%' then excluded.media_url else ${schema.lessons.mediaUrl} end`,
                position: position - 1,
                // Seeded content refreshes only while nobody has edited it in the admin (version stays ≤ seed version).
                content: sql`case when ${schema.lessons.contentVersion} <= ${pkg.contentVersion} then excluded.content else ${schema.lessons.content} end`,
                contentVersion: sql`greatest(${schema.lessons.contentVersion}, excluded.content_version)`,
              },
            });
        }
      }
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(schema.courseReviews).where(eq(schema.courseReviews.courseId, course.id));
      if (!n && course.reviews.length) {
        await tx.insert(schema.courseReviews).values(
          course.reviews.map((r) => ({ courseId: course.id, authorName: r.author, rating: r.rating, body: r.text, createdAt: new Date(`${r.date}T10:00:00Z`) })),
        );
      }
    }

    const ACHIEVEMENTS = [
      ['first-step', 'First step', 'Complete your first lesson.'],
      ['streak-7', 'Week warrior', 'Learn 7 days in a row.'],
      ['perfect-quiz', 'Sharp shooter', 'Get every answer right in a quiz.'],
      ['night-owl', 'Night owl', 'Finish a lesson after 9 pm.'],
      ['offline-ready', 'Offline ready', 'Download 3 lessons for offline study.'],
      ['finisher', 'Finisher', 'Complete a whole course.'],
      ['maker', 'Maker', 'Run your first Arduino sketch in the simulator.'],
    ] as const;
    for (const [id, name, description] of ACHIEVEMENTS) {
      await tx.insert(schema.achievements).values({ id, name, description }).onConflictDoUpdate({ target: schema.achievements.id, set: { name, description } });
    }

    const WORLDS = [
      ['solar-clinic', 'Power a rural clinic', 'engineering', 'Size a solar and battery system that keeps a vaccine fridge cold through a cloudy day.', 'live'],
      ['lake-collapse', 'The lake that went quiet', 'biology', 'Investigate why the fish population in a lake collapsed and test your hypothesis.', 'coming_soon'],
      ['unknown-powder', 'The unknown white powder', 'chemistry', 'Identify an unknown substance with a limited set of tests.', 'coming_soon'],
      ['two-accounts', 'Two accounts of 1914', 'history', 'Weigh conflicting accounts and build a defensible timeline.', 'coming_soon'],
      ['case-of-k', 'The case of K.', 'psychology', 'Analyse a fictional case study and defend an interpretation.', 'coming_soon'],
      ['footbridge', 'Design a footbridge', 'mathematics', 'Use mathematical constraints to design a safe, affordable footbridge.', 'coming_soon'],
    ] as const;
    for (const [id, title, subject, summary, status] of WORLDS) {
      await tx.insert(schema.learningWorlds).values({ id, title, subject, summary, status }).onConflictDoUpdate({ target: schema.learningWorlds.id, set: { title, subject, summary, status } });
    }
  });
  invalidateCatalog();
}

const dayString = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
};

/** The demo learner from the design brief (Amina, Python 60%, CV 25%, Budgeting complete + certificate). */
async function writeDemoLearner(tx: Tx, userId: string, now = new Date()) {
  const lessonRows = await tx.select({ id: schema.lessons.id, courseId: schema.lessons.courseId, key: schema.lessons.key }).from(schema.lessons);
  const lid = (courseId: string, key: string) => lessonRows.find((l) => l.courseId === courseId && l.key === key)!.id;
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);
  const python = COURSES.find((c) => c.id === 'python-basics')!;
  const cv = COURSES.find((c) => c.id === 'cv-writing')!;
  const budget = COURSES.find((c) => c.id === 'budgeting-basics')!;

  await tx.insert(schema.profiles).values({ userId, displayName: 'Amina', interests: ['tech-data', 'career'], weeklyGoalHours: 3, onboarded: true });
  await tx.insert(schema.learnerStats).values({ userId, dataSavedMb: 12, perfectQuizzes: 1, lastDevice: 'laptop' });
  const enrol = [
    { course: python, paidWith: 'instalments' as const, done: firstLessonKeys(python, 6), enrolled: 21, studied: 1, last: allLessons(python)[6].key },
    { course: cv, paidWith: 'free' as const, done: firstLessonKeys(cv, 2), enrolled: 9, studied: 3, last: undefined },
    { course: budget, paidWith: 'free' as const, done: allLessons(budget).map((l) => l.key), enrolled: 45, studied: 30, last: undefined },
  ];
  for (const e of enrol) {
    const complete = e.done.length === allLessons(e.course).length;
    await tx.insert(schema.enrollments).values({
      userId,
      courseId: e.course.id,
      paidWith: e.paidWith,
      status: complete ? 'completed' : 'active',
      enrolledAt: daysAgo(e.enrolled),
      completedAt: complete ? daysAgo(e.studied) : null,
      lastLessonKey: e.last ?? null,
      lastStudiedAt: daysAgo(e.studied),
    });
    for (const key of e.done) {
      await tx.insert(schema.lessonProgress).values({ userId, courseId: e.course.id, lessonId: lid(e.course.id, key), completedAt: daysAgo(e.studied + 1) });
    }
  }
  // 4-day streak ending yesterday: 20 + 25 + 15 + 30 = 90 minutes (1.5 h this week, if the week allows).
  for (const [i, minutes] of [20, 25, 15, 30].entries()) {
    await tx.insert(schema.studySessions).values({ userId, courseId: 'python-basics', localDay: dayString(daysAgo(4 - i)), minutes, source: 'lesson' });
  }
  await tx.insert(schema.certificates).values({ id: 'LMN-2026-48213', userId, courseId: 'budgeting-basics', recipientName: 'Amina', issuedAt: daysAgo(30) }).onConflictDoNothing();
  const week4Quiz = allLessons(python).find((l) => l.lesson.type === 'quiz' && l.module.week === 4)!;
  await tx.insert(schema.deadlines).values({ userId, courseId: 'python-basics', lessonId: lid('python-basics', week4Quiz.key), dueAt: new Date(now.getTime() + 2 * 86_400_000) });
  await tx.insert(schema.payments).values({
    userId,
    courseId: 'python-basics',
    amountKobo: 500_000,
    method: 'instalments',
    instalmentNumber: 1,
    instalmentsTotal: 3,
    provider: 'test',
    providerRef: 'test_seed',
    status: 'succeeded',
    idempotencyKey: 'seed-amina-python',
    dueAt: daysAgo(21),
  });
}

export async function seedDemoLearner(reset = false) {
  const d = await db();
  const [existing] = await d.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, DEMO_EMAIL));
  if (existing && !reset) return existing.id;
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  return d.transaction(async (tx) => {
    if (existing) await tx.delete(schema.users).where(eq(schema.users.id, existing.id));
    const [u] = await tx.insert(schema.users).values({ email: DEMO_EMAIL, passwordHash }).returning({ id: schema.users.id });
    await writeDemoLearner(tx, u.id);
    return u.id;
  });
}

export async function seedAdmin() {
  const e = env();
  if (!e.ADMIN_EMAIL || !e.ADMIN_PASSWORD) return;
  const d = await db();
  const email = e.ADMIN_EMAIL.toLowerCase();
  const [existing] = await d.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
  if (existing) {
    await d.update(schema.users).set({ role: 'admin' }).where(eq(schema.users.id, existing.id));
    return;
  }
  const passwordHash = await hashPassword(e.ADMIN_PASSWORD);
  await d.transaction(async (tx) => {
    const [u] = await tx.insert(schema.users).values({ email, passwordHash, role: 'admin' }).returning({ id: schema.users.id });
    await tx.insert(schema.profiles).values({ userId: u.id, displayName: 'Admin', onboarded: true });
    await tx.insert(schema.learnerStats).values({ userId: u.id });
  });
  log.info('seed.admin_created', { email });
}

export async function seedAll() {
  await seedCatalogue();
  if (env().SEED_DEMO === 'true') await seedDemoLearner();
  await seedAdmin();
}
