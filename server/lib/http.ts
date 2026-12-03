import type { Context } from 'hono';
import type { z } from 'zod';
import { HttpError } from './errors';

/** Parses and validates a JSON body; validation failures become 422 with per-field codes. */
export async function parseBody<T>(c: Context, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new HttpError(400, 'invalid_json', 'Request body must be JSON.');
  }
  return parseWith(schema, raw);
}

export function parseWith<T>(schema: z.ZodType<T>, raw: unknown): T {
  const r = schema.safeParse(raw);
  if (!r.success) {
    throw new HttpError(
      422,
      'validation_failed',
      'Some fields are not valid.',
      r.error.issues.map((i) => ({ path: i.path.join('.'), code: i.message })),
    );
  }
  return r.data;
}

export function clientIp(c: Context): string {
  return (c.req.header('x-real-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0] ?? 'local').trim();
}

export const todayParam = (c: Context) => {
  const t = c.req.query('today');
  return t && /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : new Date().toISOString().slice(0, 10);
};
