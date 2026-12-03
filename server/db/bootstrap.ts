import { env } from '../env';
import { log } from '../lib/log';
import { runMigrations } from './migrate';
import { seedAll } from './seed';

const g = globalThis as typeof globalThis & { __lumenReady?: Promise<void> };

/**
 * Local PGlite databases migrate and seed themselves on first use, so `npm run dev` needs no setup.
 * Neon (production) is migrated explicitly at deploy time (`npm run db:migrate && npm run db:seed`),
 * never on the request path.
 */
export function ensureDatabase(): Promise<void> {
  if (env().DATABASE_URL) return Promise.resolve();
  g.__lumenReady ??= (async () => {
    const started = Date.now();
    await runMigrations();
    await seedAll();
    log.info('db.local_ready', { ms: Date.now() - started });
  })().catch((err) => {
    g.__lumenReady = undefined;
    throw err;
  });
  return g.__lumenReady;
}

export function resetBootstrapForTests() {
  g.__lumenReady = undefined;
}
