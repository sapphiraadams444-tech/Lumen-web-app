import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema, type Tx } from '../db/client';
import type { SyncOp, SyncResult } from '../../src/shared/sync';
import { getCatalog } from './catalog';

type Catalog = Awaited<ReturnType<typeof getCatalog>>;
import { maybeIssueCertificate } from './learner';
import { recordEvidence, recordObservation } from './memory';
import { log } from '../lib/log';

/**
 * Applies queued offline operations. Guarantees:
 * - Idempotent: each op id is recorded in offline_sync_records inside the same transaction
 *   as its effect, so a retry after a lost response is reported as 'duplicate' and changes nothing.
 * - Authoritative: the server re-checks enrolment and lesson existence; the client cannot
 *   mark lessons in courses it is not enrolled in or mint certificates.
 * - Order-independent where possible: completions are a set (union), "last opened" and
 *   preferences are last-writer-wins on the device timestamp, notes keep both versions on conflict.
 */

const base = {
  id: z.string().uuid(),
  at: z.string().datetime({ offset: true }),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
};
const lessonKey = z.string().regex(/^[a-z0-9-]+\/[a-z0-9-]+$/i).max(80);
const courseId = z.string().regex(/^[a-z0-9-]+$/).max(80);

export const syncOpSchema = z.discriminatedUnion('type', [
  z.object({ ...base, type: z.literal('enrol_free'), courseId }),
  z.object({ ...base, type: z.literal('lesson_open'), courseId, lessonKey, device: z.enum(['phone', 'laptop']) }),
  z.object({ ...base, type: z.literal('lesson_complete'), courseId, lessonKey, minutes: z.number().int().min(0).max(600), hour: z.number().int().min(0).max(23) }),
  z.object({ ...base, type: z.literal('quiz_result'), courseId, lessonKey, score: z.number().int().min(0).max(100), total: z.number().int().min(1).max(100) }),
  z.object({
    ...base,
    type: z.literal('onboarding'),
    interests: z.array(z.string().max(40)).max(12),
    weeklyGoalHours: z.number().int().min(1).max(40).nullable(),
  }),
  z.object({ ...base, type: z.literal('weekly_goal'), hours: z.number().int().min(1).max(40).nullable() }),
  z.object({ ...base, type: z.literal('data_saved'), mb: z.number().min(0).max(2000) }),
  z.object({
    ...base,
    type: z.literal('note_upsert'),
    noteId: z.string().uuid(),
    courseId: courseId.nullable(),
    lessonKey: lessonKey.nullable(),
    body: z.string().max(20_000),
    baseVersion: z.number().int().min(0),
  }),
  z.object({ ...base, type: z.literal('note_delete'), noteId: z.string().uuid() }),
  z.object({
    ...base,
    type: z.literal('evidence'),
    skill: z.string().regex(/^[a-z0-9:_\-/. ]+$/i).max(120),
    value: z.number().min(0).max(1),
    weight: z.number().min(0.05).max(0.5),
    observation: z
      .object({ kind: z.enum(['misconception', 'strength']), code: z.string().regex(/^[a-z0-9_]+$/).max(60), detail: z.string().max(200) })
      .optional(),
  }),
  z.object({
    ...base,
    type: z.literal('sim_save'),
    sessionId: z.string().uuid(),
    kind: z.enum(['studio', 'world', 'arduino']),
    refKey: z.string().max(120),
    state: z.unknown(),
    status: z.string().max(40),
  }),
]);

export const pushSchema = z.object({ ops: z.array(z.unknown()).max(200) });

class Rejected extends Error {}

/** A device clock far in the future must not win every last-writer-wins comparison. */
function clampTime(at: string): Date {
  const t = new Date(at).getTime();
  return new Date(Math.min(t, Date.now() + 5 * 60_000));
}

async function requireEnrolment(tx: Tx, userId: string, course: string) {
  const [e] = await tx
    .select({ id: schema.enrollments.id, status: schema.enrollments.status })
    .from(schema.enrollments)
    .where(and(eq(schema.enrollments.userId, userId), eq(schema.enrollments.courseId, course)));
  if (!e || e.status === 'pending_payment' || e.status === 'cancelled') throw new Rejected('not_enrolled');
  return e;
}

function lessonIdFor(cat: Catalog, course: string, key: string): string {
  const id = cat.lessonIds.get(`${course}:${key}`);
  if (!id) throw new Rejected('unknown_lesson');
  return id;
}

async function applyOne(tx: Tx, cat: Catalog, userId: string, op: SyncOp): Promise<Record<string, unknown> | undefined> {
  const at = clampTime(op.at);
  switch (op.type) {
    case 'enrol_free': {
      const course = cat.courses.find((c) => c.id === op.courseId);
      if (!course) throw new Rejected('unknown_course');
      if (course.priceNaira > 0) throw new Rejected('payment_required');
      await tx
        .insert(schema.enrollments)
        .values({ userId, courseId: op.courseId, paidWith: 'free', status: 'active', enrolledAt: at, lastStudiedAt: at })
        .onConflictDoNothing();
      return;
    }
    case 'lesson_open': {
      await requireEnrolment(tx, userId, op.courseId);
      lessonIdFor(cat, op.courseId, op.lessonKey);
      // Last-writer-wins on device time: an old offline device cannot move another device's place backwards.
      await tx
        .update(schema.enrollments)
        .set({ lastLessonKey: op.lessonKey, lastStudiedAt: at })
        .where(
          and(
            eq(schema.enrollments.userId, userId),
            eq(schema.enrollments.courseId, op.courseId),
            sql`(${schema.enrollments.lastStudiedAt} is null or ${schema.enrollments.lastStudiedAt} <= ${at.toISOString()}::timestamptz)`,
          ),
        );
      await tx.insert(schema.learnerStats).values({ userId, lastDevice: op.device }).onConflictDoUpdate({ target: schema.learnerStats.userId, set: { lastDevice: op.device } });
      return;
    }
    case 'lesson_complete': {
      await requireEnrolment(tx, userId, op.courseId);
      const lessonId = lessonIdFor(cat, op.courseId, op.lessonKey);
      const inserted = await tx
        .insert(schema.lessonProgress)
        .values({ userId, courseId: op.courseId, lessonId, completedAt: at, secondsSpent: op.minutes * 60 })
        .onConflictDoUpdate({
          target: [schema.lessonProgress.userId, schema.lessonProgress.lessonId],
          set: { completedAt: sql`coalesce(${schema.lessonProgress.completedAt}, excluded.completed_at)` },
        })
        .returning({ completedAt: schema.lessonProgress.completedAt });
      const firstTime = inserted[0]?.completedAt?.getTime() === at.getTime();
      if (firstTime) {
        await tx.insert(schema.studySessions).values({ userId, courseId: op.courseId, lessonId, localDay: op.day, minutes: op.minutes, source: 'lesson' });
        if (op.hour >= 21 || op.hour < 5) {
          await tx.insert(schema.learnerStats).values({ userId, nightOwl: true }).onConflictDoUpdate({ target: schema.learnerStats.userId, set: { nightOwl: true } });
        }
        await recordEvidence(tx, userId, { skill: `${op.courseId}:${op.lessonKey.split('/')[0]}`, value: 0.6, weight: 0.15 });
      }
      await tx.delete(schema.deadlines).where(and(eq(schema.deadlines.userId, userId), eq(schema.deadlines.lessonId, lessonId)));
      await tx
        .update(schema.enrollments)
        .set({ lastLessonKey: op.lessonKey, lastStudiedAt: at })
        .where(
          and(
            eq(schema.enrollments.userId, userId),
            eq(schema.enrollments.courseId, op.courseId),
            sql`(${schema.enrollments.lastStudiedAt} is null or ${schema.enrollments.lastStudiedAt} <= ${at.toISOString()}::timestamptz)`,
          ),
        );
      const cert = await maybeIssueCertificate(tx, cat, userId, op.courseId);
      return { courseCompleted: cert.courseCompleted, certificateId: cert.certificateId };
    }
    case 'quiz_result': {
      await requireEnrolment(tx, userId, op.courseId);
      const lessonId = lessonIdFor(cat, op.courseId, op.lessonKey);
      const percent = Math.round((op.score / op.total) * 100);
      const [before] = await tx
        .select({ best: schema.lessonProgress.bestScore })
        .from(schema.lessonProgress)
        .where(and(eq(schema.lessonProgress.userId, userId), eq(schema.lessonProgress.lessonId, lessonId)));
      await tx
        .insert(schema.lessonProgress)
        .values({ userId, courseId: op.courseId, lessonId, bestScore: percent, attempts: 1 })
        .onConflictDoUpdate({
          target: [schema.lessonProgress.userId, schema.lessonProgress.lessonId],
          set: { bestScore: sql`greatest(coalesce(${schema.lessonProgress.bestScore}, 0), excluded.best_score)`, attempts: sql`${schema.lessonProgress.attempts} + 1` },
        });
      await tx.insert(schema.submissions).values({ id: op.id, userId, lessonId, payload: { score: op.score, total: op.total }, score: percent, passed: percent >= 60, submittedAt: at }).onConflictDoNothing();
      if (percent === 100 && (before?.best ?? 0) < 100) {
        await tx
          .insert(schema.learnerStats)
          .values({ userId, perfectQuizzes: 1 })
          .onConflictDoUpdate({ target: schema.learnerStats.userId, set: { perfectQuizzes: sql`${schema.learnerStats.perfectQuizzes} + 1` } });
      }
      await recordEvidence(tx, userId, { skill: `${op.courseId}:${op.lessonKey.split('/')[0]}`, value: percent / 100, weight: 0.4 });
      return;
    }
    case 'onboarding':
    case 'weekly_goal': {
      const set =
        op.type === 'onboarding'
          ? { interests: op.interests, weeklyGoalHours: op.weeklyGoalHours, onboarded: true, prefsUpdatedAt: at }
          : { weeklyGoalHours: op.hours, prefsUpdatedAt: at };
      await tx
        .update(schema.profiles)
        .set(set)
        .where(and(eq(schema.profiles.userId, userId), sql`${schema.profiles.prefsUpdatedAt} <= ${at.toISOString()}::timestamptz`));
      // Onboarding must stick even if a newer preference edit won the comparison above.
      if (op.type === 'onboarding') await tx.update(schema.profiles).set({ onboarded: true }).where(eq(schema.profiles.userId, userId));
      return;
    }
    case 'data_saved': {
      await tx
        .insert(schema.learnerStats)
        .values({ userId, dataSavedMb: op.mb })
        .onConflictDoUpdate({ target: schema.learnerStats.userId, set: { dataSavedMb: sql`${schema.learnerStats.dataSavedMb} + ${op.mb}` } });
      return;
    }
    case 'note_upsert': {
      const [existing] = await tx.select().from(schema.notes).where(eq(schema.notes.id, op.noteId));
      if (existing && existing.userId !== userId) throw new Rejected('forbidden');
      if (!existing) {
        await tx.insert(schema.notes).values({ id: op.noteId, userId, courseId: op.courseId, lessonKey: op.lessonKey, body: op.body, clientUpdatedAt: at, version: 1 });
        return { version: 1 };
      }
      if (existing.version === op.baseVersion || existing.body === op.body) {
        await tx.update(schema.notes).set({ body: op.body, clientUpdatedAt: at, version: existing.version + 1, deletedAt: null }).where(eq(schema.notes.id, op.noteId));
        return { version: existing.version + 1 };
      }
      // Two devices edited the same note offline. Newest edit keeps the note; the other text is
      // saved as a separate "conflicting copy" so nothing the learner typed is lost.
      const clientWins = at > existing.clientUpdatedAt;
      const loserBody = clientWins ? existing.body : op.body;
      await tx.insert(schema.notes).values({
        id: crypto.randomUUID(),
        userId,
        courseId: existing.courseId,
        lessonKey: existing.lessonKey,
        body: `[Conflicting copy]\n${loserBody}`,
        clientUpdatedAt: clientWins ? existing.clientUpdatedAt : at,
      });
      if (clientWins) await tx.update(schema.notes).set({ body: op.body, clientUpdatedAt: at, version: existing.version + 1 }).where(eq(schema.notes.id, op.noteId));
      return { conflict: true };
    }
    case 'note_delete': {
      await tx
        .update(schema.notes)
        .set({ deletedAt: at, version: sql`${schema.notes.version} + 1` })
        .where(and(eq(schema.notes.id, op.noteId), eq(schema.notes.userId, userId), sql`${schema.notes.clientUpdatedAt} <= ${at.toISOString()}::timestamptz`));
      return;
    }
    case 'evidence': {
      await recordEvidence(tx, userId, { skill: op.skill, value: op.value, weight: op.weight });
      if (op.observation) await recordObservation(tx, userId, { skill: op.skill, ...op.observation });
      return;
    }
    case 'sim_save': {
      const [existing] = await tx.select({ userId: schema.simulationSessions.userId }).from(schema.simulationSessions).where(eq(schema.simulationSessions.id, op.sessionId));
      if (existing && existing.userId !== userId) throw new Rejected('forbidden');
      const state = op.state ?? {};
      if (JSON.stringify(state).length > 200_000) throw new Rejected('too_large');
      await tx
        .insert(schema.simulationSessions)
        .values({ id: op.sessionId, userId, kind: op.kind, refKey: op.refKey, state, status: op.status, clientUpdatedAt: at })
        .onConflictDoUpdate({
          target: schema.simulationSessions.id,
          set: { state, status: op.status, clientUpdatedAt: at },
          setWhere: sql`${schema.simulationSessions.clientUpdatedAt} <= ${at.toISOString()}::timestamptz`,
        });
      return;
    }
  }
}

export async function applyOps(userId: string, rawOps: unknown[]): Promise<SyncResult[]> {
  const d = await db();
  // Read the catalogue BEFORE any transaction: a single-connection database (PGlite) would otherwise wait on itself.
  const cat = await getCatalog();
  const results: SyncResult[] = [];
  for (const raw of rawOps) {
    const parsed = syncOpSchema.safeParse(raw);
    const id = typeof (raw as { id?: unknown })?.id === 'string' ? (raw as { id: string }).id : 'unknown';
    if (!parsed.success) {
      results.push({ id, outcome: 'rejected', reason: 'invalid' });
      continue;
    }
    const op = parsed.data as SyncOp;
    try {
      // One transaction per op: a bad op cannot roll back the learner's other progress.
      const outcome = await d.transaction(async (tx) => {
        const claimed = await tx
          .insert(schema.offlineSyncRecords)
          .values({ opId: op.id, userId, type: op.type, clientCreatedAt: clampTime(op.at), outcome: 'applied' })
          .onConflictDoNothing()
          .returning({ opId: schema.offlineSyncRecords.opId });
        if (!claimed.length) return { outcome: 'duplicate' as const };
        try {
          const detail = await applyOne(tx, cat, userId, op);
          if (detail) await tx.update(schema.offlineSyncRecords).set({ detail }).where(eq(schema.offlineSyncRecords.opId, op.id));
          return { outcome: (detail?.conflict ? 'conflict' : 'applied') as 'applied' | 'conflict' };
        } catch (err) {
          if (err instanceof Rejected) {
            await tx.update(schema.offlineSyncRecords).set({ outcome: 'rejected', detail: { reason: err.message } }).where(eq(schema.offlineSyncRecords.opId, op.id));
            return { outcome: 'rejected' as const, reason: err.message };
          }
          throw err;
        }
      });
      results.push({ id: op.id, ...outcome });
    } catch (err) {
      // Unexpected failure: not recorded, so the device keeps the op and retries later.
      log.error('sync.op_failed', { userId, type: op.type, error: (err as Error).message });
      results.push({ id: op.id, outcome: 'rejected', reason: 'server_error_retry' });
    }
  }
  return results;
}
