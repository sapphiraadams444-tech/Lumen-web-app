import { and, asc, eq, gte, isNull, sql } from 'drizzle-orm';
import { db, schema, type Executor } from '../db/client';
import type { CategoryId } from '../../src/data/types';
import { allLessonKeys, getCatalog } from './catalog';
import { certificateId } from '../lib/crypto';
import type { Note } from '../../src/shared/sync';

/** The learner state the client renders (src/data/seed.ts LearnerState, minus device-only downloads). */
export interface ServerLearnerState {
  account: { name: string; email: string; role: 'learner' | 'admin' };
  onboarded: boolean;
  interests: CategoryId[];
  weeklyGoalHours: number | null;
  weeklyDoneHours: number;
  streakDays: number;
  enrolments: Record<
    string,
    { courseId: string; enrolledAt: string; paidWith: 'free' | 'card' | 'transfer' | 'instalments'; completedLessons: string[]; lastLessonKey?: string; lastStudiedAt?: string; status: string }
  >;
  certificates: Array<{ id: string; courseId: string; issuedAt: string }>;
  deadlines: Array<{ id: string; courseId: string; lessonKey: string; due: string }>;
  dataSavedMb: number;
  lastActiveDay: string | null;
  activity: Record<string, number>;
  nightOwl: boolean;
  perfectQuizzes: number;
  lastDevice: 'laptop' | 'phone';
  aiPersonalisation: boolean;
  language: string;
  /** Best quiz score per "courseId:lessonKey". */
  quizScores: Record<string, number>;
}

const DAY = 86_400_000;
const dayString = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (day: string, n: number) => dayString(new Date(new Date(`${day}T00:00:00Z`).getTime() + n * DAY));

/** Consecutive learning days ending today or yesterday (a streak survives until the day is over). */
export function computeStreak(days: string[], today: string): number {
  const set = new Set(days);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

/** Monday of the week containing `day` (weekly goals reset on Monday). */
export function weekStart(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  return addDays(day, -dow);
}

export async function getLearnerState(userId: string, today: string): Promise<ServerLearnerState> {
  const d = await db();
  const { lessonKeysById } = await getCatalog({ includeDrafts: true });
  const [userRows, enrolRows, progressRows, certRows, deadlineRows, statRows, dayRows] = await Promise.all([
    d
      .select({ email: schema.users.email, role: schema.users.role, profile: schema.profiles })
      .from(schema.users)
      .innerJoin(schema.profiles, eq(schema.profiles.userId, schema.users.id))
      .where(eq(schema.users.id, userId))
      .limit(1),
    d.select().from(schema.enrollments).where(eq(schema.enrollments.userId, userId)),
    d
      .select({ lessonId: schema.lessonProgress.lessonId, courseId: schema.lessonProgress.courseId, completedAt: schema.lessonProgress.completedAt, bestScore: schema.lessonProgress.bestScore })
      .from(schema.lessonProgress)
      .where(eq(schema.lessonProgress.userId, userId)),
    d.select().from(schema.certificates).where(and(eq(schema.certificates.userId, userId), isNull(schema.certificates.revokedAt))),
    d.select().from(schema.deadlines).where(eq(schema.deadlines.userId, userId)).orderBy(asc(schema.deadlines.dueAt)),
    d.select().from(schema.learnerStats).where(eq(schema.learnerStats.userId, userId)).limit(1),
    d
      .select({ day: schema.studySessions.localDay, minutes: sql<number>`sum(${schema.studySessions.minutes})::int` })
      .from(schema.studySessions)
      .where(and(eq(schema.studySessions.userId, userId), gte(schema.studySessions.localDay, addDays(today, -60))))
      .groupBy(schema.studySessions.localDay),
  ]);
  const u = userRows[0];
  if (!u) throw new Error('user without profile');

  const completedByCourse = new Map<string, string[]>();
  const quizScores: Record<string, number> = {};
  for (const p of progressRows) {
    const ref = lessonKeysById.get(p.lessonId);
    if (!ref) continue;
    if (p.completedAt) completedByCourse.set(p.courseId, [...(completedByCourse.get(p.courseId) ?? []), ref.key]);
    if (p.bestScore != null) quizScores[`${p.courseId}:${ref.key}`] = p.bestScore;
  }

  const activity: Record<string, number> = {};
  for (const r of dayRows) activity[String(r.day)] = Number(r.minutes);
  const days = Object.keys(activity);
  const monday = weekStart(today);
  const weekMinutes = Object.entries(activity)
    .filter(([day]) => day >= monday && day <= today)
    .reduce((n, [, m]) => n + m, 0);
  const stats = statRows[0];

  return {
    account: { name: u.profile.displayName, email: u.email, role: u.role },
    onboarded: u.profile.onboarded,
    interests: u.profile.interests as CategoryId[],
    weeklyGoalHours: u.profile.weeklyGoalHours,
    weeklyDoneHours: Math.round((weekMinutes / 60) * 10) / 10,
    streakDays: computeStreak(days, today),
    enrolments: Object.fromEntries(
      enrolRows
        .filter((e) => e.status !== 'cancelled')
        .map((e) => [
          e.courseId,
          {
            courseId: e.courseId,
            enrolledAt: e.enrolledAt.toISOString(),
            paidWith: e.paidWith,
            completedLessons: completedByCourse.get(e.courseId) ?? [],
            lastLessonKey: e.lastLessonKey ?? undefined,
            lastStudiedAt: e.lastStudiedAt?.toISOString(),
            status: e.status,
          },
        ]),
    ),
    certificates: certRows.map((c) => ({ id: c.id, courseId: c.courseId, issuedAt: c.issuedAt.toISOString() })),
    deadlines: deadlineRows
      .map((dl) => ({ id: dl.id, courseId: dl.courseId, lessonKey: lessonKeysById.get(dl.lessonId)?.key ?? '', due: dl.dueAt.toISOString() }))
      .filter((dl) => dl.lessonKey),
    dataSavedMb: Math.round((stats?.dataSavedMb ?? 0) * 10) / 10,
    lastActiveDay: days.length ? days.sort().at(-1)! : null,
    activity,
    nightOwl: stats?.nightOwl ?? false,
    perfectQuizzes: stats?.perfectQuizzes ?? 0,
    lastDevice: (stats?.lastDevice as 'laptop' | 'phone') ?? 'phone',
    aiPersonalisation: u.profile.aiPersonalisation,
    language: u.profile.language,
    quizScores,
  };
}

/**
 * Certificate rule, evaluated on the server only: the course offers a certificate, every
 * lesson of the published course is complete, and (if configured) the average best quiz
 * score meets the minimum. Idempotent: a second call returns the existing certificate.
 */
export async function maybeIssueCertificate(
  tx: Executor,
  cat: Pick<Awaited<ReturnType<typeof getCatalog>>, 'courses' | 'lessonIds'>,
  userId: string,
  courseId: string,
): Promise<{ issued: boolean; certificateId?: string; courseCompleted: boolean }> {
  const { courses, lessonIds } = cat;
  const course = courses.find((c) => c.id === courseId);
  if (!course) return { issued: false, courseCompleted: false };
  const keys = allLessonKeys(course);
  const ids = keys.map((k) => lessonIds.get(`${courseId}:${k}`)).filter((x): x is string => !!x);
  const done = await tx
    .select({ lessonId: schema.lessonProgress.lessonId, bestScore: schema.lessonProgress.bestScore })
    .from(schema.lessonProgress)
    .where(and(eq(schema.lessonProgress.userId, userId), eq(schema.lessonProgress.courseId, courseId), sql`${schema.lessonProgress.completedAt} is not null`));
  const doneIds = new Set(done.map((r) => r.lessonId));
  const complete = ids.length > 0 && ids.every((id) => doneIds.has(id));
  if (!complete) return { issued: false, courseCompleted: false };

  await tx
    .update(schema.enrollments)
    .set({ status: 'completed', completedAt: new Date() })
    .where(and(eq(schema.enrollments.userId, userId), eq(schema.enrollments.courseId, courseId), eq(schema.enrollments.status, 'active')));

  const [courseRow] = await tx.select({ certificateAvailable: schema.courses.certificateAvailable, min: schema.courses.certificateMinQuizPercent }).from(schema.courses).where(eq(schema.courses.id, courseId));
  if (!courseRow?.certificateAvailable) return { issued: false, courseCompleted: true };
  if (courseRow.min != null) {
    const scores = done.map((r) => r.bestScore).filter((s): s is number => s != null);
    const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 100;
    if (avg < courseRow.min) return { issued: false, courseCompleted: true };
  }
  const [profile] = await tx.select({ name: schema.profiles.displayName }).from(schema.profiles).where(eq(schema.profiles.userId, userId));
  const inserted = await tx
    .insert(schema.certificates)
    .values({ id: certificateId(), userId, courseId, recipientName: profile?.name ?? 'Learner' })
    .onConflictDoNothing({ target: [schema.certificates.userId, schema.certificates.courseId] })
    .returning({ id: schema.certificates.id });
  if (inserted[0]) return { issued: true, certificateId: inserted[0].id, courseCompleted: true };
  const [existing] = await tx.select({ id: schema.certificates.id }).from(schema.certificates).where(and(eq(schema.certificates.userId, userId), eq(schema.certificates.courseId, courseId)));
  return { issued: false, certificateId: existing?.id, courseCompleted: true };
}

export async function listNotes(userId: string): Promise<Note[]> {
  const d = await db();
  const rows = await d
    .select()
    .from(schema.notes)
    .where(and(eq(schema.notes.userId, userId), isNull(schema.notes.deletedAt)))
    .orderBy(asc(schema.notes.clientUpdatedAt));
  return rows.map((n) => ({ id: n.id, courseId: n.courseId, lessonKey: n.lessonKey, body: n.body, updatedAt: n.clientUpdatedAt.toISOString(), version: n.version }));
}
