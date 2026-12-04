import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless';
import type { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { neonConfig, Pool } from '@neondatabase/serverless';
import { env } from '../env';
import { log } from '../lib/log';
import * as schema from './schema';

/**
 * One database handle per process (re-used across warm serverless invocations).
 * - DATABASE_URL set → Neon over WebSockets with a small pool (supports interactive transactions).
 * - Otherwise → PGlite, a real Postgres 17 compiled to WASM, stored on disk for local dev
 *   or in memory for tests. Same schema and migrations as production.
 */
export type DB = ReturnType<typeof drizzlePglite<typeof schema>>;

// Kept on globalThis so the dev server's module reloads reuse one PGlite (a second instance
// on the same data directory would corrupt it). Serverless: one per warm instance, as usual.
const g = globalThis as typeof globalThis & { __lumenDb?: Promise<DB> };

async function create(): Promise<DB> {
  const e = env();
  if (e.DATABASE_URL) {
    if (typeof WebSocket === 'undefined') {
      const { default: ws } = await import('ws');
      neonConfig.webSocketConstructor = ws;
    }
    // Neon's pooled endpoint (-pooler) handles many short-lived serverless connections; keep each instance small.
    const pool = new Pool({ connectionString: e.DATABASE_URL, max: 5, idleTimeoutMillis: 10_000 });
    // An idle connection that errors (dropped socket, bad credentials) must not crash the whole function.
    pool.on('error', (err: Error) => log.error('db.pool_error', { error: err.message.slice(0, 300) }));
    return drizzleNeon({ client: pool, schema }) as unknown as DB;
  }
  // Loaded only here (local dev and tests), so the production bundle never needs PGlite.
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const dir = e.NODE_ENV === 'test' ? undefined : e.PGLITE_DIR;
  if (dir) {
    const { mkdirSync } = await import('node:fs');
    mkdirSync(dir, { recursive: true });
  }
  const client = new PGlite(dir);
  return drizzle({ client, schema });
}

export function db(): Promise<DB> {
  g.__lumenDb ??= create().catch((err) => {
    g.__lumenDb = undefined;
    throw err;
  });
  return g.__lumenDb;
}

/** Tests: start from a fresh in-memory database. */
export function resetDbForTests() {
  g.__lumenDb = undefined;
}

export { schema };

/** A database handle or an open transaction: services accept either. */
export type Tx = Parameters<Parameters<DB['transaction']>[0]>[0];
export type Executor = DB | Tx;
