import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { csrf } from 'hono/csrf';
import { secureHeaders } from 'hono/secure-headers';
import { HTTPException } from 'hono/http-exception';
import { sql } from 'drizzle-orm';
import { db } from './db/client';
import { ConfigError, env } from './env';
import { aiConfigured } from './ai';
import { HttpError } from './lib/errors';
import { clientIp } from './lib/http';
import { rateLimit } from './lib/rateLimit';
import { log } from './lib/log';
import { loadUser, type AppEnv } from './lib/session';
import { auth } from './routes/auth';
import { learning } from './routes/learning';
import { ai } from './routes/ai';
import { admin } from './routes/admin';
import { ensureDatabase } from './db/bootstrap';
import { captureException } from './lib/monitoring';

/** The whole API as one Hono app: mounted by server/vercel.ts on Vercel and by the Vite dev server locally. */
export function createApp() {
  const app = new Hono<AppEnv>().basePath('/api');

  app.use(async (c, next) => {
    const requestId = c.req.header('x-vercel-id') ?? crypto.randomUUID();
    c.set('requestId', requestId);
    const started = Date.now();
    await next();
    c.header('x-request-id', requestId);
    log.info('http', { method: c.req.method, path: c.req.path, status: c.res.status, ms: Date.now() - started, requestId, userId: c.get('user')?.id });
  });
  app.use(secureHeaders());
  // Mutations must come from this site (Origin check) on top of SameSite=Lax cookies.
  app.use(csrf());
  app.use(
    bodyLimit({
      maxSize: 2 * 1024 * 1024,
      onError: () => {
        throw new HttpError(413, 'too_large', 'Request is too large.');
      },
    }),
  );
  app.use(async (_c, next) => {
    await ensureDatabase();
    await next();
  });
  // A ceiling on changes from one network address, whatever the route (reads stay free). High on purpose:
  // a whole school or campus can share one public address.
  app.use(async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD' && c.req.method !== 'OPTIONS') await rateLimit(`ip-write:${clientIp(c)}`, 600, 60);
    await next();
  });
  app.use(loadUser);
  app.use(async (c, next) => {
    await next();
    // API responses are personal unless a route says otherwise.
    if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store');
  });

  app.get('/health', async (c) => {
    const d = await db();
    const started = Date.now();
    await d.execute(sql`select 1`);
    return c.json({
      ok: true,
      database: { driver: env().DATABASE_URL ? 'neon' : 'pglite', latencyMs: Date.now() - started },
      ai: aiConfigured(),
      payments: env().PAYMENTS_MODE,
      email: !!env().RESEND_API_KEY,
      time: new Date().toISOString(),
    });
  });

  app.route('/auth', auth);
  app.route('/', learning);
  app.route('/ai', ai);
  app.route('/admin', admin);

  app.notFound((c) => c.json({ error: { code: 'not_found', message: 'No such endpoint.' } }, 404));
  app.onError((err, c) => {
    if (err instanceof HttpError) {
      if (err.status === 429) {
        const retry = (err.details as { retryAfterSeconds?: number } | undefined)?.retryAfterSeconds;
        if (retry) c.header('Retry-After', String(retry));
      }
      return c.json({ error: { code: err.code, message: err.message, details: err.details } }, err.status);
    }
    if (err instanceof HTTPException) return err.getResponse();
    if (err instanceof ConfigError) {
      // Names of missing/invalid settings only, never values. Fix them in the host's environment variables.
      log.error('server.misconfigured', { path: c.req.path, settings: err.settings, error: err.message.slice(0, 300) });
      return c.json({ error: { code: 'server_misconfigured', message: 'The server is not fully set up yet. Please try again later.', details: { settings: err.settings } } }, 503);
    }
    const cause = String((err as { cause?: unknown }).cause ?? '');
    if (/password authentication failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|does not exist|connection terminated|websocket/i.test(cause)) {
      // The database cannot be reached or rejects the login: DATABASE_URL is wrong or Neon is down.
      log.error('db.unavailable', { path: c.req.path, cause: cause.slice(0, 300), requestId: c.get('requestId') });
      return c.json({ error: { code: 'database_unavailable', message: 'We cannot reach our database right now. Please try again shortly.' } }, 503);
    }
    log.error('http.unhandled', {
      path: c.req.path,
      error: err.message.slice(0, 400),
      cause: String((err as { cause?: unknown }).cause ?? '').slice(0, 300),
      stack: err.stack?.split('\n').slice(0, 4).join(' | '),
      requestId: c.get('requestId'),
    });
    captureException(err, { path: c.req.path, requestId: c.get('requestId') });
    return c.json({ error: { code: 'server_error', message: 'Something went wrong on our side. Your work is saved on this device.' } }, 500);
  });
  return app;
}
