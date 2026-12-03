import { sql } from 'drizzle-orm';
import { db, schema } from '../db/client';
import { HttpError } from './errors';

/**
 * Fixed-window limiter stored in Postgres, so it holds across serverless instances.
 * One atomic upsert per check; good for the launch scale (hundreds of users), swap for Redis later.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<void> {
  const d = await db();
  const now = new Date();
  const windowStart = new Date(Math.floor(now.getTime() / (windowSeconds * 1000)) * windowSeconds * 1000);
  const rows = await d
    .insert(schema.rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: schema.rateLimits.key,
      set: {
        count: sql`case when ${schema.rateLimits.windowStart} = ${windowStart.toISOString()}::timestamptz then ${schema.rateLimits.count} + 1 else 1 end`,
        windowStart,
      },
    })
    .returning({ count: schema.rateLimits.count });
  if ((rows[0]?.count ?? 0) > limit) {
    throw new HttpError(429, 'rate_limited', 'Too many requests. Please wait a moment and try again.', {
      retryAfterSeconds: Math.ceil((windowStart.getTime() + windowSeconds * 1000 - now.getTime()) / 1000),
    });
  }
}
