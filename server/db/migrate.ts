import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate as migrateNeon } from 'drizzle-orm/neon-serverless/migrator';
import { env } from '../env';
import { db } from './client';

const here = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = path.resolve(here, '../../drizzle');

/** Applies pending SQL migrations from drizzle/ (tracked in drizzle.__drizzle_migrations). */
export async function runMigrations(folder = MIGRATIONS_DIR) {
  const d = await db();
  if (env().DATABASE_URL) await migrateNeon(d as never, { migrationsFolder: folder });
  else {
    // Local PGlite only: loaded on demand so the production bundle never needs the PGlite package.
    const { migrate: migratePglite } = await import('drizzle-orm/pglite/migrator');
    await migratePglite(d, { migrationsFolder: folder });
  }
}
