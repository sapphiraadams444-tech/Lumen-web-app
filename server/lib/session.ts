import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { and, eq, gt } from 'drizzle-orm';
import { db, schema } from '../db/client';
import { env } from '../env';
import { randomToken, sha256 } from './crypto';
import { forbidden, unauthorized } from './errors';

export const SESSION_COOKIE = 'lumen_session';
const SESSION_DAYS = 30;

export interface SessionUser {
  id: string;
  email: string;
  role: 'learner' | 'admin';
  sessionId: string;
}

export type AppEnv = { Variables: { user: SessionUser | null; requestId: string } };

export async function createSession(c: Context, userId: string) {
  const token = randomToken();
  const d = await db();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await d.insert(schema.sessions).values({ id: sha256(token), userId, expiresAt, userAgent: c.req.header('user-agent')?.slice(0, 200) });
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env().NODE_ENV === 'production',
    sameSite: 'Lax',
    path: '/',
    expires: expiresAt,
  });
}

export async function destroySession(c: Context) {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const d = await db();
    await d.delete(schema.sessions).where(eq(schema.sessions.id, sha256(token)));
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

/** Resolves the cookie to a user on every request (one indexed lookup). */
export const loadUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('user', null);
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const d = await db();
    const rows = await d
      .select({ id: schema.users.id, email: schema.users.email, role: schema.users.role, sessionId: schema.sessions.id, disabledAt: schema.users.disabledAt })
      .from(schema.sessions)
      .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
      .where(and(eq(schema.sessions.id, sha256(token)), gt(schema.sessions.expiresAt, new Date())))
      .limit(1);
    const row = rows[0];
    if (row && !row.disabledAt) c.set('user', { id: row.id, email: row.email, role: row.role, sessionId: row.sessionId });
  }
  await next();
};

export function requireUser(c: Context<AppEnv>): SessionUser {
  const user = c.get('user');
  if (!user) throw unauthorized();
  return user;
}

export function requireAdmin(c: Context<AppEnv>): SessionUser {
  const user = requireUser(c);
  if (user.role !== 'admin') throw forbidden();
  return user;
}
