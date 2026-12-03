import { and, desc, eq, sql } from 'drizzle-orm';
import { db, schema, type Executor } from '../db/client';

/**
 * Personal Learning Memory: structured evidence, not chat transcripts.
 * - mastery_records: one 0–1 score per skill, an exponential moving average of evidence
 *   (quiz percentages, lesson completion, chalkboard checks, teach-back ratings).
 * - learning_observations: counted patterns ("sign_error" ×3) the tutor can target.
 * Learners can see all of it (GET /api/me/memory) and switch personalisation off.
 */
export async function recordEvidence(tx: Executor, userId: string, e: { skill: string; value: number; weight: number }) {
  const value = Math.max(0, Math.min(1, e.value));
  const w = Math.max(0.05, Math.min(1, e.weight));
  await tx
    .insert(schema.masteryRecords)
    .values({ userId, skill: e.skill, mastery: value * w, evidenceCount: 1, lastEvidenceAt: new Date() })
    .onConflictDoUpdate({
      target: [schema.masteryRecords.userId, schema.masteryRecords.skill],
      set: {
        mastery: sql`${schema.masteryRecords.mastery} + (${value} - ${schema.masteryRecords.mastery}) * ${w}`,
        evidenceCount: sql`${schema.masteryRecords.evidenceCount} + 1`,
        lastEvidenceAt: new Date(),
      },
    });
}

export async function recordObservation(
  tx: Executor,
  userId: string,
  o: { skill: string; kind: 'misconception' | 'strength' | 'preference' | 'revision'; code: string; detail: string },
) {
  await tx
    .insert(schema.learningObservations)
    .values({ userId, ...o })
    .onConflictDoUpdate({
      target: [schema.learningObservations.userId, schema.learningObservations.skill, schema.learningObservations.code],
      set: { occurrences: sql`${schema.learningObservations.occurrences} + 1`, lastSeenAt: new Date(), detail: o.detail },
    });
}

export interface MemorySnapshot {
  mastery: Array<{ skill: string; mastery: number; evidenceCount: number; lastEvidenceAt: string | null }>;
  observations: Array<{ skill: string; kind: string; code: string; detail: string; occurrences: number; lastSeenAt: string }>;
}

export async function getMemory(userId: string): Promise<MemorySnapshot> {
  const d = await db();
  const [mastery, observations] = await Promise.all([
    d.select().from(schema.masteryRecords).where(eq(schema.masteryRecords.userId, userId)).orderBy(desc(schema.masteryRecords.lastEvidenceAt)).limit(100),
    d.select().from(schema.learningObservations).where(eq(schema.learningObservations.userId, userId)).orderBy(desc(schema.learningObservations.occurrences)).limit(50),
  ]);
  return {
    mastery: mastery.map((m) => ({ skill: m.skill, mastery: Math.round(m.mastery * 100) / 100, evidenceCount: m.evidenceCount, lastEvidenceAt: m.lastEvidenceAt?.toISOString() ?? null })),
    observations: observations.map((o) => ({ skill: o.skill, kind: o.kind, code: o.code, detail: o.detail, occurrences: o.occurrences, lastSeenAt: o.lastSeenAt.toISOString() })),
  };
}

/** Compact, non-identifying summary for AI prompts (no names, emails or note text). */
export async function memoryForPrompt(userId: string): Promise<string> {
  const d = await db();
  const [profile] = await d.select({ on: schema.profiles.aiPersonalisation }).from(schema.profiles).where(eq(schema.profiles.userId, userId));
  if (!profile?.on) return 'Personalisation is off for this learner.';
  const m = await getMemory(userId);
  const weak = m.mastery.filter((x) => x.evidenceCount >= 2 && x.mastery < 0.5).slice(0, 5);
  const strong = m.mastery.filter((x) => x.mastery >= 0.75).slice(0, 5);
  const patterns = m.observations.filter((o) => o.kind === 'misconception' && o.occurrences >= 2).slice(0, 5);
  return [
    weak.length ? `Needs practice: ${weak.map((w) => `${w.skill} (${Math.round(w.mastery * 100)}%)`).join(', ')}.` : '',
    strong.length ? `Strong: ${strong.map((s) => s.skill).join(', ')}.` : '',
    patterns.length ? `Repeated mistakes: ${patterns.map((p) => `${p.detail} (×${p.occurrences})`).join('; ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ') || 'No learning history yet.';
}

export async function clearMemory(userId: string) {
  const d = await db();
  await d.delete(schema.masteryRecords).where(eq(schema.masteryRecords.userId, userId));
  await d.delete(schema.learningObservations).where(and(eq(schema.learningObservations.userId, userId)));
}
