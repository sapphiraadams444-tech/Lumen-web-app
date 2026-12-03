import { defineConfig } from 'drizzle-kit';

// `npm run db:generate` diffs server/db/schema.ts against drizzle/ and writes a new SQL migration.
// Migrations are applied by server/db/migrate.ts (Neon or the local PGlite database).
export default defineConfig({
  dialect: 'postgresql',
  schema: './server/db/schema.ts',
  out: './drizzle',
  strict: true,
});
