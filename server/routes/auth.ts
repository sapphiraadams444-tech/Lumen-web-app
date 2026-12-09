import { Hono } from 'hono';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '../db/client';
import { env } from '../env';
import { hashPassword, randomToken, sha256, verifyPassword } from '../lib/crypto';
import { HttpError, badRequest } from '../lib/errors';
import { log } from '../lib/log';
import { rateLimit } from '../lib/rateLimit';
import { createSession, destroySession, requireUser, type AppEnv } from '../lib/session';
import { clientIp, parseBody } from '../lib/http';

const email = z
  .string()
  .trim()
  .toLowerCase()
  .email()
  .max(254);
// 8+ characters, not only digits; checked against the most common breached choices.
const COMMON = new Set(['password', 'password1', '12345678', '123456789', 'qwertyui', 'iloveyou', 'abcdefgh', '11111111', 'lumenlumen']);
const password = z
  .string()
  .min(8, 'password_too_short')
  .max(200)
  .refine((p) => !/^\d+$/.test(p), 'password_only_digits')
  .refine((p) => !COMMON.has(p.toLowerCase()), 'password_too_common');

const registerBody = z.object({ name: z.string().trim().min(1).max(60), email, password });
const loginBody = z.object({ email, password: z.string().min(1).max(200) });

// A fixed hash to compare against when the email does not exist, so response time does not reveal accounts.
let dummyHash: Promise<string> | undefined;

export const auth = new Hono<AppEnv>()
  .post('/register', async (c) => {
    const body = await parseBody(c, registerBody);
    await rateLimit(`register:${clientIp(c)}`, 10, 3600);
    const d = await db();
    const [existing] = await d.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, body.email));
    if (existing) throw new HttpError(409, 'email_taken', 'An account with this email already exists. Log in instead.');
    const passwordHash = await hashPassword(body.password);
    const userId = await d.transaction(async (tx) => {
      const [u] = await tx.insert(schema.users).values({ email: body.email, passwordHash }).returning({ id: schema.users.id });
      // Only a first name is stored: the app never needs a full name, age, phone or address.
      await tx.insert(schema.profiles).values({ userId: u.id, displayName: body.name.split(/\s+/)[0].slice(0, 40) });
      await tx.insert(schema.learnerStats).values({ userId: u.id });
      return u.id;
    });
    await createSession(c, userId);
    log.info('auth.registered', { userId });
    return c.json({ ok: true }, 201);
  })
  .post('/login', async (c) => {
    const body = await parseBody(c, loginBody);
    await rateLimit(`login:${clientIp(c)}`, 30, 900);
    await rateLimit(`login:${body.email}`, 10, 900);
    const d = await db();
    const [u] = await d.select().from(schema.users).where(eq(schema.users.email, body.email));
    dummyHash ??= hashPassword('not-a-real-password');
    const ok = await verifyPassword(body.password, u?.passwordHash ?? (await dummyHash));
    if (!u || !ok || u.disabledAt) throw new HttpError(401, 'invalid_credentials', 'That email and password do not match.');
    await createSession(c, u.id);
    return c.json({ ok: true });
  })
  .post('/logout', async (c) => {
    await destroySession(c);
    return c.json({ ok: true });
  })
  .get('/session', (c) => {
    const user = c.get('user');
    return c.json({ user: user ? { id: user.id, email: user.email, role: user.role } : null });
  })
  .post('/forgot', async (c) => {
    const { email: addr } = await parseBody(c, z.object({ email }));
    await rateLimit(`forgot:${clientIp(c)}`, 10, 3600);
    await rateLimit(`forgot:${addr}`, 3, 3600);
    const d = await db();
    const [u] = await d.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, addr));
    if (u) {
      const token = randomToken();
      await d.insert(schema.passwordResets).values({ tokenHash: sha256(token), userId: u.id, expiresAt: new Date(Date.now() + 30 * 60_000) });
      const link = `${env().APP_URL}/reset-password?token=${token}`;
      await sendResetEmail(addr, link);
    }
    // Same answer either way: the form must not reveal which emails have accounts.
    return c.json({ ok: true });
  })
  .post('/reset', async (c) => {
    const body = await parseBody(c, z.object({ token: z.string().min(20).max(200), password }));
    await rateLimit(`reset:${clientIp(c)}`, 20, 3600);
    const d = await db();
    const done = await d.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(schema.passwordResets)
        .where(and(eq(schema.passwordResets.tokenHash, sha256(body.token)), isNull(schema.passwordResets.usedAt), gt(schema.passwordResets.expiresAt, new Date())));
      if (!row) return null;
      await tx.update(schema.passwordResets).set({ usedAt: new Date() }).where(eq(schema.passwordResets.tokenHash, row.tokenHash));
      await tx.update(schema.users).set({ passwordHash: await hashPassword(body.password) }).where(eq(schema.users.id, row.userId));
      // Log out every device: whoever had the old password loses access.
      await tx.delete(schema.sessions).where(eq(schema.sessions.userId, row.userId));
      return row.userId;
    });
    if (!done) throw badRequest('reset_invalid', 'This reset link has expired or was already used. Ask for a new one.');
    await createSession(c, done);
    return c.json({ ok: true });
  })
  .post('/password', async (c) => {
    const user = requireUser(c);
    // Guessing the current password from a stolen session: a handful of tries per 15 minutes.
    await rateLimit(`password:${user.id}`, 5, 900);
    const body = await parseBody(c, z.object({ current: z.string().max(200), next: password }));
    const d = await db();
    const [u] = await d.select().from(schema.users).where(eq(schema.users.id, user.id));
    if (!(await verifyPassword(body.current, u.passwordHash))) throw new HttpError(401, 'invalid_credentials', 'Your current password is not right.');
    await d.update(schema.users).set({ passwordHash: await hashPassword(body.next) }).where(eq(schema.users.id, user.id));
    return c.json({ ok: true });
  });

async function sendResetEmail(to: string, link: string) {
  const e = env();
  if (!e.RESEND_API_KEY) {
    // No email provider configured. In development the link is logged so the flow can be tested.
    if (e.NODE_ENV !== 'production') log.info('auth.reset_link_dev_only', { link });
    else log.warn('auth.reset_email_not_configured');
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${e.RESEND_API_KEY}` },
    body: JSON.stringify({
      from: e.EMAIL_FROM,
      to,
      subject: 'Reset your Lumen password',
      text: `Someone asked to reset your Lumen password. If it was you, open this link within 30 minutes:\n\n${link}\n\nIf it wasn't you, ignore this email; your password stays the same.`,
    }),
  });
  if (!res.ok) log.error('auth.reset_email_failed', { status: res.status });
}
