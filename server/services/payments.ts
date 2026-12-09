import { and, eq, sql } from 'drizzle-orm';
import { db, schema } from '../db/client';
import { env } from '../env';
import { HttpError, badRequest, notFound } from '../lib/errors';
import { findCourse } from './catalog';
import { log } from '../lib/log';
import { isCourseComingSoon } from '../../src/shared/courseAvailability';

/**
 * Enrolment and payments. Prices are in naira on the client and kobo in the database.
 * Instalments: 3 monthly payments, the first due today (the remainder rounded onto the first).
 *
 * Provider integration is deliberately behind PaymentProvider: no real provider is wired until
 * its credentials and webhook are configured and verified. PAYMENTS_MODE=test records
 * successful "test" payments for development; it is forced off in production.
 */
export const INSTALMENTS = 3;

export interface PaymentPlanLine {
  number: number;
  amountKobo: number;
  dueAt: string;
}

export function planFor(priceKobo: number, method: 'card' | 'transfer' | 'instalments', start = new Date()): PaymentPlanLine[] {
  if (method !== 'instalments') return [{ number: 1, amountKobo: priceKobo, dueAt: start.toISOString() }];
  const base = Math.floor(priceKobo / INSTALMENTS / 100) * 100; // whole naira per instalment
  const first = priceKobo - base * (INSTALMENTS - 1);
  return Array.from({ length: INSTALMENTS }, (_, i) => {
    const due = new Date(start);
    due.setMonth(due.getMonth() + i);
    return { number: i + 1, amountKobo: i === 0 ? first : base, dueAt: due.toISOString() };
  });
}

interface PaymentProvider {
  id: string;
  /** Charges the amount due today. Returns a provider reference on success. */
  charge(input: { userId: string; courseId: string; amountKobo: number; idempotencyKey: string; testOutcome?: 'decline' }): Promise<{ ok: true; ref: string } | { ok: false; reason: string }>;
}

const testProvider: PaymentProvider = {
  id: 'test',
  async charge({ idempotencyKey, testOutcome }) {
    // Test mode only: the client's documented test card asks for a decline, to exercise the failure screen.
    if (testOutcome === 'decline') return { ok: false, reason: 'declined' };
    return { ok: true, ref: `test_${idempotencyKey}` };
  },
};

export function paymentsMode(): 'test' | 'disabled' {
  return provider() ? 'test' : 'disabled';
}

function provider(): PaymentProvider | null {
  return env().PAYMENTS_MODE === 'test' ? testProvider : null;
}

export async function enrolInCourse(
  userId: string,
  input: { courseId: string; method: 'free' | 'card' | 'transfer' | 'instalments'; idempotencyKey: string; testOutcome?: 'decline' },
): Promise<{ status: 'active'; enrolmentId: string; payments: Array<{ number: number; amountNaira: number; dueAt: string; status: string }> }> {
  const course = await findCourse(input.courseId);
  if (!course) throw notFound('course');
  if (isCourseComingSoon(course)) throw new HttpError(409, 'course_coming_soon', 'This course is coming soon. Free courses are available now.');
  const d = await db();
  const priceKobo = Math.round(course.priceNaira * 100);

  if (priceKobo === 0) {
    if (input.method !== 'free') throw badRequest('free_course', 'This course is free; no payment is needed.');
    const [row] = await d
      .insert(schema.enrollments)
      .values({ userId, courseId: course.id, paidWith: 'free', status: 'active' })
      .onConflictDoUpdate({ target: [schema.enrollments.userId, schema.enrollments.courseId], set: { status: 'active' } })
      .returning({ id: schema.enrollments.id });
    return { status: 'active', enrolmentId: row.id, payments: [] };
  }

  if (input.method === 'free') throw new HttpError(402, 'payment_required', 'This course has a fee.');
  if (input.method === 'instalments' && !course.instalmentsAvailable) throw badRequest('instalments_unavailable');

  // Same idempotency key = same attempt: return the earlier result instead of charging again.
  const previous = await d
    .select()
    .from(schema.payments)
    .where(and(eq(schema.payments.userId, userId), eq(schema.payments.idempotencyKey, input.idempotencyKey)));
  const plan = planFor(priceKobo, input.method);
  const summary = (rows: typeof previous) =>
    rows
      .sort((a, b) => a.instalmentNumber - b.instalmentNumber)
      .map((p) => ({ number: p.instalmentNumber, amountNaira: p.amountKobo / 100, dueAt: p.dueAt.toISOString(), status: p.status }));
  const firstPrev = previous.find((p) => p.instalmentNumber === 1);
  if (firstPrev?.status === 'succeeded') {
    const [e] = await d.select({ id: schema.enrollments.id }).from(schema.enrollments).where(and(eq(schema.enrollments.userId, userId), eq(schema.enrollments.courseId, course.id)));
    return { status: 'active', enrolmentId: e.id, payments: summary(previous) };
  }

  const p = provider();
  if (!p) throw new HttpError(503, 'payments_unavailable', 'Card and transfer payments are not available yet. Free courses work as normal.');

  const result = await p.charge({ userId, courseId: course.id, amountKobo: plan[0].amountKobo, idempotencyKey: input.idempotencyKey, testOutcome: input.testOutcome });
  if (!result.ok) {
    await d
      .insert(schema.payments)
      .values({ userId, courseId: course.id, amountKobo: plan[0].amountKobo, method: input.method, instalmentNumber: 1, instalmentsTotal: plan.length, provider: p.id, status: 'failed', idempotencyKey: input.idempotencyKey })
      .onConflictDoNothing();
    log.warn('payment.failed', { userId, courseId: course.id, reason: result.reason });
    throw new HttpError(402, 'payment_failed', 'The payment did not go through. You have not been charged.', { reason: result.reason });
  }

  return d.transaction(async (tx) => {
    const [enrol] = await tx
      .insert(schema.enrollments)
      .values({ userId, courseId: course.id, paidWith: input.method, status: 'active' })
      .onConflictDoUpdate({ target: [schema.enrollments.userId, schema.enrollments.courseId], set: { status: 'active', paidWith: input.method } })
      .returning({ id: schema.enrollments.id });
    const rows = await tx
      .insert(schema.payments)
      .values(
        plan.map((line) => ({
          userId,
          courseId: course.id,
          enrollmentId: enrol.id,
          amountKobo: line.amountKobo,
          method: input.method as 'card' | 'transfer' | 'instalments',
          instalmentNumber: line.number,
          instalmentsTotal: plan.length,
          dueAt: new Date(line.dueAt),
          provider: p.id,
          providerRef: line.number === 1 ? result.ref : null,
          status: (line.number === 1 ? 'succeeded' : 'pending') as 'succeeded' | 'pending',
          idempotencyKey: input.idempotencyKey,
        })),
      )
      .onConflictDoUpdate({ target: [schema.payments.userId, schema.payments.idempotencyKey, schema.payments.instalmentNumber], set: { status: sql`excluded.status`, providerRef: sql`excluded.provider_ref`, enrollmentId: enrol.id } })
      .returning();
    return { status: 'active' as const, enrolmentId: enrol.id, payments: summary(rows) };
  });
}
